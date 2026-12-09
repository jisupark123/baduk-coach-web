-- ─────────────────────────────────────────────────────────────
-- 떠난 참가자 정리 : 멤버 단위 활동 신호 · 유예 뒤 자동 퇴장 · 재입장 요청
--
--   참가자가 "나가기" 없이 탭을 닫으면 멤버 행(room_members)이 남는다. 화면에는 오프라인 아바타로
--   계속 보이고 정원(max_room_members)도 차지한다. 서버는 Presence 를 볼 수 없으므로, 방 화면이
--   이미 보내고 있는 활동 신호(touch_room)를 멤버 단위로도 기록하고, 신호가 유예 시간(member_grace)
--   이상 끊긴 멤버를 pg_cron 이 내보낸다.
--
--   유예 시간 안에서는 아무것도 달라지지 않는다 — 멤버 행이 그대로라 새로고침 · 잠깐의 끊김 뒤에도
--   승인 없이 들어오고, 다른 참가자에게는 오프라인으로 보이며, 정원에도 포함된다.
--   유예가 지나 내보내진 사람은 방 화면에서 초대 링크 없이 재입장을 요청할 수 있다(방장 승인 필요).
--
--   방장도 같은 규칙이다. 방장 heartbeat · 90초 승계(claim_room_ownership)를 없애고, 방장의 신호가
--   유예 시간 이상 끊기면 같은 cron 이 남은 멤버에게 방장을 넘긴 뒤 이전 방장을 내보낸다.
-- ─────────────────────────────────────────────────────────────

-- ─────────────────────────────────────────────
-- room_member_activity : 멤버의 마지막 활동 시각
--
--   room_members 에 컬럼으로 두지 않는 이유 — 갱신할 때마다 room_members_broadcast 트리거가
--   방 전원에게 'members' 이벤트를 쏜다. 멤버 행이 지워지면 cascade 로 함께 사라진다.
--   private 스키마 + RLS(정책 없음 = 전부 거부). 접근은 security definer 함수로만 한다.
-- ─────────────────────────────────────────────
create table private.room_member_activity (
  room_id      uuid not null,
  user_id      uuid not null,
  last_seen_at timestamptz not null default now(),
  primary key (room_id, user_id),
  foreign key (room_id, user_id) references public.room_members(room_id, user_id) on delete cascade
);

create index room_member_activity_last_seen_idx on private.room_member_activity (last_seen_at);

alter table private.room_member_activity enable row level security;

-- ─────────────────────────────────────────────
-- room_member_expirations : 유예가 지나 내보내진 사람
--
--   · 방 화면이 "방이 없다"와 "자리를 오래 비워 내보내졌다"를 구분하는 근거
--   · 초대 링크 없이 재입장을 요청할 자격 — 이 기록이 없으면 방 ID 만으로는 요청할 수 없다
--   다시 멤버가 되면 지운다(트리거). 방이 지워지면 cascade 로 사라진다.
-- ─────────────────────────────────────────────
create table private.room_member_expirations (
  room_id    uuid not null references public.rooms(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  expired_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

alter table private.room_member_expirations enable row level security;

-- 신호가 이 시간 이상 끊긴 멤버를 내보낸다.
-- 클라이언트 상수 MEMBER_GRACE_MS 와 맞춰야 한다 (src/features/rooms/activity.ts — spec 이 두 값을 대조한다).
create or replace function private.member_grace()
returns interval language sql immutable set search_path = '' as $$
  select interval '5 minutes'
$$;

-- ─────────────────────────────────────────────
-- 멤버 활동 기록 — throttle(room_touch_throttle) 안이면 아무것도 쓰지 않는다
-- ─────────────────────────────────────────────
create or replace function private.record_member_activity(p_room_id uuid, p_user_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into private.room_member_activity (room_id, user_id, last_seen_at)
  values (p_room_id, p_user_id, now())
  on conflict (room_id, user_id) do update set last_seen_at = excluded.last_seen_at
   where private.room_member_activity.last_seen_at < now() - private.room_touch_throttle();
$$;

-- ─────────────────────────────────────────────
-- 멤버가 되는 순간 활동 행을 만들고 만료 기록을 지운다
--   승인 직후 아직 방 화면을 열지 않은 사람이 곧바로 정리 대상이 되지 않는다.
--   입장 경로(create_room · approve_join_request)를 고치지 않아도 된다.
-- ─────────────────────────────────────────────
create or replace function private.init_member_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.room_member_activity (room_id, user_id, last_seen_at)
  values (new.room_id, new.user_id, now())
  on conflict (room_id, user_id) do update set last_seen_at = excluded.last_seen_at;

  delete from private.room_member_expirations
   where room_id = new.room_id and user_id = new.user_id;

  return null;
end; $$;

create trigger room_members_init_activity after insert on public.room_members
  for each row execute function private.init_member_activity();

-- ─────────────────────────────────────────────
-- touch_room : 멤버 활동도 함께 기록한다
--   이미 배포된 클라이언트가 부르는 RPC 의 안쪽만 바꾼다 — 새 코드를 받지 못한 열린 탭도 보호된다.
-- ─────────────────────────────────────────────
create or replace function public.touch_room(p_room_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_room_member(p_room_id) then
    return false;
  end if;

  perform private.record_room_activity(p_room_id);
  perform private.record_member_activity(p_room_id, (select auth.uid()));

  return true;
end; $$;

-- ─────────────────────────────────────────────
-- 방장 heartbeat · 90초 승계 제거
--   방장의 생존 신호는 멤버 활동(touch_room)으로 충분하고, 방장 교체는 expire_idle_members 가 한다.
--   새 코드를 받지 못한 열린 탭이 이 RPC 들을 부르면 실패하지만, 클라이언트가 실패를 삼킨다.
-- ─────────────────────────────────────────────
drop function public.claim_room_ownership(uuid, uuid);
drop function public.touch_room_owner(uuid);
drop trigger rooms_owner_heartbeat on public.rooms;
drop function private.touch_owner_heartbeat_on_owner_change();
drop function private.owner_grace();
drop table private.room_owner_heartbeats;

-- 방장을 넘길 때 "지금 접속 중"으로 보는 기준 — 신호 간격(60초)의 두 배.
-- 유예 안에 있지만 이미 탭을 닫은 사람보다 화면을 열어 둔 사람에게 먼저 넘긴다.
create or replace function private.member_online_window()
returns interval language sql immutable set search_path = '' as $$
  select interval '2 minutes'
$$;

-- ─────────────────────────────────────────────
-- expire_idle_members : 신호가 member_grace 이상 끊긴 멤버를 내보낸다. 내보낸 수를 반환한다.
--
--   1) 방장의 신호가 끊긴 방 — 유예 안에 있는 다른 멤버에게 방장을 넘긴다.
--      후보: 접속 중(member_online_window) → editor → 입장이 오래된 순 (동률이면 user_id).
--      넘길 사람이 없으면 방장을 그대로 둔다 — 방장 없는 방을 만들지 않는다. 그런 방은 아무도 없는
--      방이므로 방 정리(cleanup_idle_rooms)가 통째로 지운다.
--   2) 방장이 아니면서 신호가 끊긴 멤버를 지우고 만료 기록을 남긴다. 1) 에서 방장을 넘겨준 이전 방장도
--      여기서 함께 나간다.
--
--   활동 행이 없으면 입장 시각으로 본다 (백필에서 빠진 멤버).
--   방 행을 잠근다 — 방장을 바꾸는 RPC(leave_room · transfer_room_ownership)와 직렬화해, 지우는 중인
--   멤버가 방장이 되는 일을 막는다. skip locked 라 그 RPC 들과 다투지 않고 다음 실행으로 미룬다.
--   방장 교체는 rooms_broadcast('room'), 멤버 행 삭제는 room_members_broadcast('members') 트리거로
--   방 전원에게 전달된다.
-- ─────────────────────────────────────────────
create or replace function private.expire_idle_members(p_limit int default 500)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_expired int;
begin
  with stale as (
    select r.id, r.owner_id
      from public.rooms r
      left join public.room_members om
        on om.room_id = r.id and om.user_id = r.owner_id
      left join private.room_member_activity oa
        on oa.room_id = r.id and oa.user_id = r.owner_id
     where coalesce(oa.last_seen_at, om.joined_at, r.created_at) < now() - private.member_grace()
     limit p_limit
     for update of r skip locked
  ),
  successors as (
    select s.id,
           (select m.user_id
              from public.room_members m
              left join private.room_member_activity a
                on a.room_id = m.room_id and a.user_id = m.user_id
             where m.room_id = s.id
               and m.user_id <> s.owner_id
               and coalesce(a.last_seen_at, m.joined_at) >= now() - private.member_grace()
             order by (coalesce(a.last_seen_at, m.joined_at) >= now() - private.member_online_window()) desc,
                      (m.role = 'editor') desc, m.joined_at, m.user_id
             limit 1) as next_owner
      from stale s
  )
  update public.rooms r
     set owner_id = s.next_owner
    from successors s
   where r.id = s.id and s.next_owner is not null;

  with targets as (
    select m.room_id, m.user_id
      from public.room_members m
      join public.rooms r on r.id = m.room_id
      left join private.room_member_activity a
        on a.room_id = m.room_id and a.user_id = m.user_id
     where m.user_id <> r.owner_id
       and coalesce(a.last_seen_at, m.joined_at) < now() - private.member_grace()
     order by coalesce(a.last_seen_at, m.joined_at)
     limit p_limit
     for update of r, m skip locked
  ),
  gone as (
    delete from public.room_members m
     using targets t
     where m.room_id = t.room_id and m.user_id = t.user_id
    returning m.room_id, m.user_id
  )
  insert into private.room_member_expirations (room_id, user_id, expired_at)
  select room_id, user_id, now() from gone
  on conflict (room_id, user_id) do update set expired_at = excluded.expired_at;

  get diagnostics v_expired = row_count;

  return v_expired;
end; $$;

-- ─────────────────────────────────────────────
-- transfer_room_ownership : 방 행을 먼저 잠근다
--   기존에는 멤버 확인과 UPDATE 사이에 대상이 나가면(leave_room · expire_idle_members) 멤버가 아닌
--   사람이 방장이 될 수 있었다. 잠금을 얻은 뒤 확인하면 그 사이에 끼어들 수 없다.
-- ─────────────────────────────────────────────
create or replace function public.transfer_room_ownership(p_room_id uuid, p_new_owner uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_rows int;
begin
  perform 1 from public.rooms where id = p_room_id for update;

  if not exists (
    select 1 from public.room_members
     where room_id = p_room_id and user_id = p_new_owner
  ) then
    raise exception 'not_a_member';
  end if;

  update public.rooms set owner_id = p_new_owner
   where id = p_room_id and owner_id = (select auth.uid());

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end; $$;

-- ─────────────────────────────────────────────
-- is_expired_room_member : 내가 이 방에서 유예가 지나 내보내진 사람인가
--   방 화면이 not-found 대신 재입장 안내를 띄울지 판단한다. 방의 존재는 멤버였던 사람에게만 드러난다.
-- ─────────────────────────────────────────────
create or replace function public.is_expired_room_member(p_room_id uuid)
returns boolean language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from private.room_member_expirations e
     where e.room_id = p_room_id and e.user_id = (select auth.uid())
  );
$$;

-- ─────────────────────────────────────────────
-- request_room_rejoin : 내보내진 사람이 초대 링크 없이 다시 입장을 요청한다
--   반환: { status: 'joined' | 'pending', room_id } — join_room_by_invite 와 같은 계약
--   만료 기록이 있는 사람만 요청할 수 있다. 승인 · 정원 검사 · 색 배정은 기존 승인 흐름
--   (approve_join_request)을 그대로 탄다 — 역할 · 색은 새로 배정된다.
-- ─────────────────────────────────────────────
create or replace function public.request_room_rejoin(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'unauthenticated';
  end if;

  -- 이미 멤버 — 승인 절차 없이 바로 입장
  if exists (
    select 1 from public.room_members
     where room_id = p_room_id and user_id = v_user_id
  ) then
    return jsonb_build_object('status', 'joined', 'room_id', p_room_id);
  end if;

  if not exists (
    select 1 from private.room_member_expirations
     where room_id = p_room_id and user_id = v_user_id
  ) then
    raise exception 'forbidden';
  end if;

  -- 대기 요청 등록. 이미 대기 중이면 부분 유니크 인덱스가 걸러낸다.
  insert into public.room_join_requests (room_id, user_id)
  values (p_room_id, v_user_id)
  on conflict do nothing;

  return jsonb_build_object('status', 'pending', 'room_id', p_room_id);
end; $$;

-- ─────────────────────────────────────────────
-- 기존 멤버 백필 — 지금 시각으로 찍는다
--   비워 두면 첫 실행이 입장 시각으로 판정해 접속 중인 사람까지 내보낸다.
--   사람이 있는 탭은 이후 신호로 유지되고, 이미 떠난 멤버는 배포 뒤 member_grace 가 지나면 정리된다.
-- ─────────────────────────────────────────────
insert into private.room_member_activity (room_id, user_id, last_seen_at)
select room_id, user_id, now() from public.room_members
on conflict (room_id, user_id) do nothing;

-- ─────────────────────────────────────────────
-- 실행 권한
--   API 로 여는 것은 is_expired_room_member · request_room_rejoin 뿐이다.
-- ─────────────────────────────────────────────
revoke execute on function private.member_grace()                      from public, anon, authenticated;
revoke execute on function private.member_online_window()              from public, anon, authenticated;
revoke execute on function private.record_member_activity(uuid, uuid)  from public, anon, authenticated;
revoke execute on function private.init_member_activity()              from public, anon, authenticated;
revoke execute on function private.expire_idle_members(int)            from public, anon, authenticated;
revoke execute on function public.is_expired_room_member(uuid)         from public, anon;
revoke execute on function public.request_room_rejoin(uuid)            from public, anon;
grant  execute on function public.is_expired_room_member(uuid)         to authenticated;
grant  execute on function public.request_room_rejoin(uuid)            to authenticated;

-- ─────────────────────────────────────────────
-- 스케줄 (pg_cron, UTC)
--   1분마다 정리 → 마지막 신호 후 약 member_grace ~ member_grace + 1분 사이에 내보내진다.
--   방 정리(10분 주기)와 따로 둔다 — 같은 주기면 유예 5분이 최대 15분까지 늘어진다.
--   실행 이력(cron.job_run_details)이 하루 1440행씩 쌓인다. 기존 purge-cron-history 가 7일 지난 이력을 비운다.
-- ─────────────────────────────────────────────
select cron.schedule(
  'expire-idle-members',
  '* * * * *',
  $$select private.expire_idle_members()$$
);
