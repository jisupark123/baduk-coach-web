-- ─────────────────────────────────────────────────────────────
-- 입장 승인제로 전환
--   · 초대 링크는 무기한 · 재발급 없음 · 방장만 조회
--   · 링크로 들어오면 곧바로 멤버가 되지 않고 방장 승인을 기다린다
-- ─────────────────────────────────────────────────────────────

-- 재발급이 없어지면 revoked 는 영영 false 인 죽은 컬럼이 된다
drop function if exists public.rotate_room_invite(uuid);
drop index if exists public.room_invites_one_active;
alter table public.room_invites drop column revoked;

-- 방당 초대 토큰은 하나. 방 생성 시 발급되고 그대로 유지된다.
create unique index room_invites_one_per_room on public.room_invites (room_id);

-- 초대 링크는 방장만 본다
drop policy "멤버는 초대 링크 조회" on public.room_invites;

create policy "방장만 초대 링크 조회" on public.room_invites
  for select to authenticated
  using ( private.is_room_owner(room_id) );

-- ─────────────────────────────────────────────
-- room_join_requests : 초대 링크로 들어온 사람의 입장 요청
--   업로드 요청과 달리 여러 명이 동시에 대기할 수 있으므로 큐다.
--   중복만 (room_id, user_id) 로 막는다.
-- ─────────────────────────────────────────────
create table public.room_join_requests (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.rooms(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  status      text not null default 'pending'
                check (status in ('pending', 'approved', 'rejected')),
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);

create index room_join_requests_room_idx on public.room_join_requests (room_id);

-- 한 사람이 같은 방에 대기 요청을 겹쳐 쌓지 못한다.
-- 거부된 뒤 다시 요청하는 것은 허용한다 (실수로 거부한 경우를 막지 않기 위해).
create unique index room_join_requests_one_pending
  on public.room_join_requests (room_id, user_id) where status = 'pending';

alter table public.room_join_requests enable row level security;

-- 요청자는 아직 멤버가 아니므로 본인 요청은 스스로 볼 수 있어야 한다
create policy "멤버 또는 본인은 입장 요청 조회" on public.room_join_requests
  for select to authenticated
  using ( user_id = (select auth.uid()) or private.is_room_member(room_id) );
-- INSERT · UPDATE 정책 없음 → 요청·처리는 전부 RPC 로만 (토큰 검증 · 정원 검사 포함)

create policy "요청자 취소 · 방장 정리" on public.room_join_requests
  for delete to authenticated
  using ( user_id = (select auth.uid()) or private.is_room_owner(room_id) );

-- ─────────────────────────────────────────────
-- 초대 토큰으로 입장 요청
--   반환: { status: 'joined' | 'pending', room_id }
--   이미 멤버면 승인 없이 그대로 들여보낸다.
-- ─────────────────────────────────────────────
drop function if exists public.join_room_by_invite(text);

create function public.join_room_by_invite(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room_id uuid;
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  select room_id into v_room_id
    from public.room_invites
   where token = p_token;

  if v_room_id is null then
    raise exception 'invalid_invite';
  end if;

  -- 이미 멤버 — 승인 절차 없이 바로 입장
  if exists (
    select 1 from public.room_members
     where room_id = v_room_id and user_id = v_user_id
  ) then
    return jsonb_build_object('status', 'joined', 'room_id', v_room_id);
  end if;

  -- 대기 요청 등록. 이미 대기 중이면 부분 유니크 인덱스가 걸러낸다.
  insert into public.room_join_requests (room_id, user_id)
  values (v_room_id, v_user_id)
  on conflict do nothing;

  return jsonb_build_object('status', 'pending', 'room_id', v_room_id);
end; $$;

-- ─────────────────────────────────────────────
-- 입장 요청 허용 — 방장만
--   정원 검사는 요청이 아니라 이 시점에 한다. 요청은 얼마든 쌓여도 되고,
--   정원이 차는 순간부터 나머지 승인이 실패한다.
-- ─────────────────────────────────────────────
create or replace function public.approve_join_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_room_id uuid;
  v_user_id uuid;
begin
  select room_id, user_id into v_room_id, v_user_id
    from public.room_join_requests
   where id = p_request_id and status = 'pending';

  if v_room_id is null then
    return false;   -- 이미 처리됐거나 없는 요청
  end if;

  if not private.is_room_owner(v_room_id) then
    raise exception 'forbidden';
  end if;

  if (select count(*) from public.room_members where room_id = v_room_id)
       >= private.max_room_members() then
    raise exception 'room_full';
  end if;

  insert into public.room_members (room_id, user_id, role, color)
  values (v_room_id, v_user_id, 'editor', private.pick_room_color(v_room_id))
  on conflict (room_id, user_id) do nothing;

  update public.room_join_requests
     set status = 'approved', resolved_at = now()
   where id = p_request_id;

  return true;
end; $$;

-- ─────────────────────────────────────────────
-- 입장 요청 거부 — 방장만
-- ─────────────────────────────────────────────
create or replace function public.reject_join_request(p_request_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_room_id uuid;
begin
  select room_id into v_room_id
    from public.room_join_requests
   where id = p_request_id and status = 'pending';

  if v_room_id is null then
    return false;
  end if;

  if not private.is_room_owner(v_room_id) then
    raise exception 'forbidden';
  end if;

  update public.room_join_requests
     set status = 'rejected', resolved_at = now()
   where id = p_request_id;

  return true;
end; $$;

-- ─────────────────────────────────────────────
-- 입장 요청 → 방장에게 알림
--   요청자는 아직 멤버가 아니라 방 채널을 구독할 수 없다.
--   요청자 쪽 대기 화면은 자기 요청 행을 직접 폴링한다.
-- ─────────────────────────────────────────────
create or replace function public.notify_join_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('id', new.id, 'user_id', new.user_id, 'status', new.status),
    'join', public.room_topic(new.room_id), true
  );
  return null;
end; $$;

create trigger room_join_requests_broadcast after insert or update on public.room_join_requests
  for each row execute function public.notify_join_request();

revoke execute on function public.notify_join_request() from public, anon, authenticated;
revoke execute on function public.approve_join_request(uuid) from anon;
revoke execute on function public.reject_join_request(uuid)  from anon;
revoke execute on function public.join_room_by_invite(text)  from anon;
