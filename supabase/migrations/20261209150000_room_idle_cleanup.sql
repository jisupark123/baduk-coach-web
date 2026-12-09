-- ─────────────────────────────────────────────────────────────
-- 방치된 방 정리 : 방 단위 활동 신호 · 유휴 방 자동 삭제
--
--   복기는 한 번 하고 끝나는 세션이다. 참가자가 모두 탭을 닫고 떠나면(leave_room 을 거치지 않으면)
--   방이 DB 에 영원히 남는다. 서버는 Presence 를 볼 수 없으므로, 방 화면을 연 멤버가 주기적으로
--   활동 신호(touch_room)를 보내고, 일정 시간(room_idle_ttl) 신호가 끊긴 방을 pg_cron 이 지운다.
--
--   room_owner_heartbeats 를 쓰지 않는 이유 — 방장이 접속해 있을 때만 찍힌다. 방장이 끊기고 승계할
--   editor 가 없으면(viewer 만 남으면) 멈추므로 "누군가 있다"는 신호가 못 된다.
-- ─────────────────────────────────────────────────────────────

-- ─────────────────────────────────────────────
-- room_activity : 방의 마지막 활동 시각
--
--   rooms 에 컬럼으로 두지 않는 이유는 room_owner_heartbeats 와 같다 — 갱신할 때마다
--   rooms_broadcast 트리거가 방 전원에게 'room' 이벤트를 쏜다.
--   private 스키마 + RLS(정책 없음 = 전부 거부). 접근은 security definer 함수로만 한다.
-- ─────────────────────────────────────────────
create table private.room_activity (
  room_id        uuid primary key references public.rooms(id) on delete cascade,
  last_active_at timestamptz not null default now()
);

create index room_activity_last_active_idx on private.room_activity (last_active_at);

alter table private.room_activity enable row level security;

-- 신호가 이 시간 이상 끊긴 방을 지운다.
-- 클라이언트 상수 ROOM_IDLE_TTL_MS 와 맞춰야 한다 (src/features/rooms/activity.ts — spec 이 두 값을 대조한다).
create or replace function private.room_idle_ttl()
returns interval language sql immutable set search_path = '' as $$
  select interval '10 minutes'
$$;

-- 같은 방의 여러 멤버가 신호를 보내도 이 간격 안에서는 한 번만 쓴다 (쓰기 폭주 방지)
create or replace function private.room_touch_throttle()
returns interval language sql immutable set search_path = '' as $$
  select interval '30 seconds'
$$;

-- ─────────────────────────────────────────────
-- 활동 기록 공통 함수 — throttle 안이면 아무것도 쓰지 않는다
-- ─────────────────────────────────────────────
create or replace function private.record_room_activity(p_room_id uuid)
returns void language sql security definer set search_path = '' as $$
  insert into private.room_activity (room_id, last_active_at)
  values (p_room_id, now())
  on conflict (room_id) do update set last_active_at = excluded.last_active_at
   where private.room_activity.last_active_at < now() - private.room_touch_throttle();
$$;

-- ─────────────────────────────────────────────
-- 방 생성 시 활동 행을 만든다 — create_room 을 고치지 않고도 새 방이 곧바로 정리 대상이 되지 않는다
-- ─────────────────────────────────────────────
create or replace function private.init_room_activity()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.room_activity (room_id, last_active_at)
  values (new.id, now())
  on conflict (room_id) do nothing;
  return null;
end; $$;

create trigger rooms_init_activity after insert on public.rooms
  for each row execute function private.init_room_activity();

-- ─────────────────────────────────────────────
-- touch_room : 방 화면을 연 멤버가 주기적으로 호출한다. 멤버가 아니면 false.
--   역할(editor · viewer)·게스트 여부와 관계없이 멤버면 누구나 방을 살려 둔다.
-- ─────────────────────────────────────────────
create or replace function public.touch_room(p_room_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_room_member(p_room_id) then
    return false;
  end if;

  perform private.record_room_activity(p_room_id);

  return true;
end; $$;

-- ─────────────────────────────────────────────
-- touch_room_owner : 방장 heartbeat 도 활동으로 센다
--   배포 직후 새 코드를 받지 못한 열린 탭(touch_room 을 부르지 않는다)의 방을 보호한다.
--   방장 heartbeat 는 이전 코드에도 있으므로 방장이 접속해 있는 방은 지워지지 않는다.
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

  perform private.record_room_activity(p_room_id);

  return true;
end; $$;

-- ─────────────────────────────────────────────
-- cleanup_idle_rooms : 활동이 room_idle_ttl 이상 끊긴 방을 지운다. 지운 방 수를 반환한다.
--
--   활동 행이 없으면 방 생성 시각으로 본다 (트리거 이전에 만들어졌고 백필에서 빠진 방).
--   멤버 · 수순 · 변화도 · 초대 · 입장/업로드 요청 · heartbeat · 활동 행은 cascade 로 함께 지워진다.
--   한 번에 p_limit 개까지만 지워 잠금을 짧게 유지한다 — 남은 방은 다음 실행이 처리한다.
--   skip locked : leave_room · claim_room_ownership 처럼 방 행을 잡고 있는 트랜잭션과 다투지 않는다.
-- ─────────────────────────────────────────────
create or replace function private.cleanup_idle_rooms(p_limit int default 200)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_deleted int;
begin
  with targets as (
    select r.id
      from public.rooms r
      left join private.room_activity a on a.room_id = r.id
     where coalesce(a.last_active_at, r.created_at) < now() - private.room_idle_ttl()
     order by coalesce(a.last_active_at, r.created_at)
     limit p_limit
     for update of r skip locked
  )
  delete from public.rooms r
   using targets t
   where r.id = t.id;

  get diagnostics v_deleted = row_count;

  return v_deleted;
end; $$;

-- ─────────────────────────────────────────────
-- 기존 방 백필 — 지금 시각으로 찍는다
--   사람이 있는 방은 이후 신호로 유지되고, 이미 방치된 방은 배포 뒤 room_idle_ttl 이 지나면 정리된다.
-- ─────────────────────────────────────────────
insert into private.room_activity (room_id, last_active_at)
select id, now() from public.rooms
on conflict (room_id) do nothing;

-- ─────────────────────────────────────────────
-- 실행 권한
--   touch_room 만 API 로 연다. 나머지는 트리거 · RPC · cron 내부 전용이다.
-- ─────────────────────────────────────────────
revoke execute on function private.room_idle_ttl()              from public, anon, authenticated;
revoke execute on function private.room_touch_throttle()        from public, anon, authenticated;
revoke execute on function private.record_room_activity(uuid)   from public, anon, authenticated;
revoke execute on function private.init_room_activity()         from public, anon, authenticated;
revoke execute on function private.cleanup_idle_rooms(int)      from public, anon, authenticated;
revoke execute on function public.touch_room(uuid)              from public, anon;
grant  execute on function public.touch_room(uuid)              to authenticated;

-- ─────────────────────────────────────────────
-- 스케줄 (pg_cron, UTC)
--   10분마다 정리 → 마지막 신호 후 약 room_idle_ttl ~ room_idle_ttl + 10분 사이에 지워진다.
--   사용자가 적어도 비용은 같다(인덱스 조회 한 번). 주기는 삭제 시점의 편차만 정한다.
--   실행 이력(cron.job_run_details)이 하루 144행씩 쌓이므로 주 1회 7일 지난 이력을 비운다.
--   cron.schedule 은 같은 이름이면 덮어쓴다 — db reset 으로 다시 적용해도 중복되지 않는다.
-- ─────────────────────────────────────────────
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'cleanup-idle-rooms',
  '*/10 * * * *',
  $$select private.cleanup_idle_rooms()$$
);

select cron.schedule(
  'purge-cron-history',
  '0 19 * * 0',  -- 일요일 19:00 UTC = 월요일 04:00 KST
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);
