-- ─────────────────────────────────────────────────────────────
-- M7 — 방 라이프사이클 : 방장 heartbeat · 승계 · 퇴장
--
--   방장이 사라진 방(탭이 죽음 · 네트워크 단절)을 다른 멤버가 이어받을 수 있어야 하고,
--   방장이 정상 퇴장할 때는 방이 주인 없이 남지 않아야 한다.
-- ─────────────────────────────────────────────────────────────

-- ─────────────────────────────────────────────
-- room_owner_heartbeats : 방장이 살아 있다는 서버 쪽 증거
--
--   rooms 에 last_seen 컬럼을 두지 않는 이유 — 갱신할 때마다 rooms_broadcast 트리거가
--   방 전원에게 'room' 이벤트를 쏜다. 주기적으로 찍는 값이 매번 전원에게 퍼지면 안 된다.
--   별도 테이블이면 broadcast 트리거가 걸리지 않는다.
--
--   private 스키마라 API 로 노출되지 않지만 심층 방어로 RLS 도 켠다 (정책 없음 = 전부 거부).
--   접근은 security definer 함수로만 한다.
-- ─────────────────────────────────────────────
create table private.room_owner_heartbeats (
  room_id uuid primary key references public.rooms(id) on delete cascade,
  seen_at timestamptz not null default now()
);

alter table private.room_owner_heartbeats enable row level security;

-- 방장이 끊겼다고 보는 유예 시간.
-- 클라이언트 상수 OWNER_GRACE_MS 와 맞춰야 한다 (TS 쪽을 바꾸면 여기도 바꾼다).
create or replace function private.owner_grace()
returns interval language sql immutable set search_path = '' as $$
  select interval '90 seconds'
$$;

-- ─────────────────────────────────────────────
-- 방 생성 · 방장 교체 시 heartbeat 를 now() 로 찍는다
--   새 방장이 곧바로 다시 승계 대상이 되지 않게 한다 (이전 방장의 오래된 heartbeat 를 물려받지 않는다).
-- ─────────────────────────────────────────────
create or replace function private.touch_owner_heartbeat_on_owner_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.room_owner_heartbeats (room_id, seen_at)
  values (new.id, now())
  on conflict (room_id) do update set seen_at = excluded.seen_at;
  return null;
end; $$;

create trigger rooms_owner_heartbeat after insert or update of owner_id on public.rooms
  for each row execute function private.touch_owner_heartbeat_on_owner_change();

revoke execute on function private.touch_owner_heartbeat_on_owner_change() from public, anon, authenticated;

-- ─────────────────────────────────────────────
-- touch_room_owner : 방장이 주기적으로 호출한다. 방장이 아니면 false.
-- ─────────────────────────────────────────────
create or replace function public.touch_room_owner(p_room_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_room_owner(p_room_id) then
    return false;
  end if;

  insert into private.room_owner_heartbeats (room_id, seen_at)
  values (p_room_id, now())
  on conflict (room_id) do update set seen_at = excluded.seen_at;

  return true;
end; $$;

-- ─────────────────────────────────────────────
-- claim_room_ownership : 끊긴 방장의 방을 이어받는다
--
--   서버는 Presence 를 볼 수 없다. heartbeat 검사가 없으면 아무 멤버나 방장이 접속 중인 동안에도
--   RPC 를 직접 불러 소유권을 빼앗을 수 있으므로, 방장의 heartbeat 가 유예 시간 이상 끊겼을
--   때만 허용한다. 행이 없으면 만료로 본다(마이그레이션 이전에 만들어진 방).
--   방 행을 잠가 동시 승계를 직렬화하므로 여럿이 동시에 시도해도 하나만 true 다.
--
--   p_old_owner : 호출자가 "끊겼다"고 판단한 방장. 이미 다른 사람이 승계했으면 false.
--   반환: true = 내가 방장이 됨 · false = 승계 불가(이미 승계됨 · 방장이 살아 있음)
-- ─────────────────────────────────────────────
create or replace function public.claim_room_ownership(p_room_id uuid, p_old_owner uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room    public.rooms%rowtype;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;

  if not found then
    raise exception 'room_not_found';
  end if;

  -- 방장 후보는 편집 멤버만. viewer 는 방장이 될 수 없다
  if not exists (
    select 1 from public.room_members
     where room_id = p_room_id and user_id = v_user_id and role = 'editor'
  ) then
    raise exception 'forbidden';
  end if;

  -- 이미 다른 사람이 승계했거나, 내가 이미 방장이다
  if v_room.owner_id is distinct from p_old_owner or v_room.owner_id = v_user_id then
    return false;
  end if;

  -- 방장이 유예 시간 안에 신호를 보냈다면 살아 있는 것이다. 행이 없으면 만료로 본다.
  if exists (
    select 1 from private.room_owner_heartbeats h
     where h.room_id = p_room_id and h.seen_at > now() - private.owner_grace()
  ) then
    return false;
  end if;

  -- heartbeat 는 rooms_owner_heartbeat 트리거가 새 방장 기준으로 다시 찍는다
  update public.rooms set owner_id = v_user_id where id = p_room_id;

  return true;
end; $$;

-- ─────────────────────────────────────────────
-- leave_room : 방 퇴장
--   반환: 'left' | 'deleted'
--
--   방장이 나가면 방이 주인 없이 남지 않도록 소유권을 넘기고 나간다.
--   혼자 남은 방장이면 방을 지운다 (멤버·수순·초대 토큰은 cascade).
--   후보 선정: p_new_owner 가 (호출자가 아닌) editor 멤버면 그 사람,
--   아니면 입장이 가장 오래된 editor (동률이면 user_id), editor 가 없으면 아무 멤버.
-- ─────────────────────────────────────────────
create or replace function public.leave_room(p_room_id uuid, p_new_owner uuid default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_user_id   uuid := (select auth.uid());
  v_room      public.rooms%rowtype;
  v_next      uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  select * into v_room from public.rooms where id = p_room_id for update;

  if not found then
    raise exception 'room_not_found';
  end if;

  if not exists (
    select 1 from public.room_members
     where room_id = p_room_id and user_id = v_user_id
  ) then
    raise exception 'not_a_member';
  end if;

  if v_room.owner_id = v_user_id then
    if p_new_owner is not null and p_new_owner <> v_user_id and exists (
      select 1 from public.room_members
       where room_id = p_room_id and user_id = p_new_owner and role = 'editor'
    ) then
      v_next := p_new_owner;
    else
      select m.user_id into v_next
        from public.room_members m
       where m.room_id = p_room_id and m.user_id <> v_user_id
       order by (m.role = 'editor') desc, m.joined_at, m.user_id
       limit 1;
    end if;

    if v_next is null then
      delete from public.rooms where id = p_room_id;
      return 'deleted';
    end if;

    update public.rooms set owner_id = v_next where id = p_room_id;
  end if;

  delete from public.room_members
   where room_id = p_room_id and user_id = v_user_id;

  return 'left';
end; $$;

-- ─────────────────────────────────────────────
-- guard_room_columns : SECURITY INVOKER 로 재정의
--
--   기존 문제 — rooms UPDATE 정책이 편집 가능자 전원에게 열려 있어, 일반 참가자가
--   API 로 owner_id · locked 를 직접 쓸 수 있었다 (방장 탈취 · 잠금 해제).
--
--   이 함수는 definer 였기 때문에 "누가 쓰고 있는가"를 current_user 로 알 수 없었다.
--   invoker 로 두면 current_user 가
--     · 'authenticated' / 'anon' → PostgREST 직접 쓰기
--     · 그 외(함수 소유자)         → security definer RPC 경로
--   로 갈린다. 위임·승계는 RPC(transfer_room_ownership · claim_room_ownership ·
--   leave_room)로만 일어나야 하므로 직접 쓰기에서는 owner_id 를 막는다.
-- ─────────────────────────────────────────────
create or replace function public.guard_room_columns()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  v_direct boolean := current_user in ('authenticated', 'anon');
begin
  if v_direct and new.owner_id is distinct from old.owner_id then
    raise exception 'forbidden_owner';
  end if;

  if v_direct
     and new.locked is distinct from old.locked
     and old.owner_id is distinct from (select auth.uid()) then
    raise exception 'forbidden_locked';
  end if;

  if new.edit_mode is distinct from old.edit_mode
     and old.owner_id <> (select auth.uid()) then
    raise exception 'forbidden_edit_mode';
  end if;

  if old.variation_session_id is not null
     and new.variation_session_id is not null
     and new.view_index is distinct from old.view_index then
    raise exception 'variation_locked_view';
  end if;

  return new;
end; $$;

-- ─────────────────────────────────────────────
-- room_members DELETE 정책 교체
--   방장 본인의 행을 직접 지우면 방장 없는 방이 생긴다 — leave_room 으로만 나간다.
--   일반 멤버의 본인 퇴장, 방장의 타인 추방은 그대로 허용한다.
-- ─────────────────────────────────────────────
drop policy "본인 퇴장 · 방장 추방" on public.room_members;

create policy "본인 퇴장 · 방장 추방" on public.room_members
  for delete to authenticated
  using (
    (user_id = (select auth.uid()) and not private.is_room_owner(room_id))
    or (user_id <> (select auth.uid()) and private.is_room_owner(room_id))
  );

-- ─────────────────────────────────────────────
-- 실행 권한
-- ─────────────────────────────────────────────
revoke execute on function public.touch_room_owner(uuid)              from public, anon;
revoke execute on function public.claim_room_ownership(uuid, uuid)    from public, anon;
revoke execute on function public.leave_room(uuid, uuid)              from public, anon;
grant  execute on function public.touch_room_owner(uuid)              to authenticated;
grant  execute on function public.claim_room_ownership(uuid, uuid)    to authenticated;
grant  execute on function public.leave_room(uuid, uuid)              to authenticated;
