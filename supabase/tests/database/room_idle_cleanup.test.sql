-- 방치된 방 정리 (20261209150000_room_idle_cleanup.sql)
--   판정: 활동 신호(touch_room · touch_room_owner · 방 생성)가 기록되는가, 신호가 room_idle_ttl 이상 끊긴 방만
--   지워지고 하위 데이터가 함께 사라지는가, 권한이 막혀 있는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(31);

-- ─────────────────────────────────────────────
-- 준비 : 사용자 · 로그인 흉내
-- ─────────────────────────────────────────────
insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000a1', 'idle-owner@baduk.test',  '{"name":"방장"}', false),
  ('00000000-0000-0000-0000-0000000000a2', 'idle-viewer@baduk.test', '{"name":"관전"}', false),
  ('00000000-0000-0000-0000-0000000000a3', 'idle-other@baduk.test',  '{"name":"외부"}', false),
  ('00000000-0000-0000-0000-0000000000a4', null,                     '{}',              true);

-- 호출자를 authenticated 역할의 해당 사용자로 바꾼다. 되돌릴 때는 reset role
create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end; $$;

-- 방 활동 시각을 과거로 돌린다 (postgres 로 호출)
create function pg_temp.age_room(p_room uuid, p_age interval) returns void language sql as $$
  update private.room_activity set last_active_at = now() - p_age where room_id = p_room;
$$;

create function pg_temp.room_exists(p_room uuid) returns boolean language sql as $$
  select exists (select 1 from public.rooms where id = p_room);
$$;

-- ─────────────────────────────────────────────
-- 1. 구성
-- ─────────────────────────────────────────────
select has_table('private', 'room_activity', '활동 테이블이 있다');
select is(private.room_idle_ttl(), interval '10 minutes', '유휴 판정 시간은 10분');
select is(
  (select schedule from cron.job where jobname = 'cleanup-idle-rooms'),
  '*/10 * * * *',
  '정리 작업이 10분마다 예약돼 있다'
);
select is(
  (select command from cron.job where jobname = 'cleanup-idle-rooms'),
  'select private.cleanup_idle_rooms()',
  '정리 작업은 cleanup_idle_rooms 를 부른다'
);
select isnt_empty(
  $$select 1 from cron.job where jobname = 'purge-cron-history'$$,
  'cron 실행 이력 정리 작업이 예약돼 있다'
);

-- ─────────────────────────────────────────────
-- 2. 방 생성 → 활동 행
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
create temp table t_rooms as
  select public.create_room('idle-a', 9) as a,
         public.create_room('idle-b', 9) as b,
         public.create_room('idle-c', 9) as c;
reset role;

grant select on t_rooms to authenticated;

select ok(
  (select last_active_at > now() - interval '5 seconds' from private.room_activity where room_id = (select a from t_rooms)),
  '방을 만들면 활동 행이 지금 시각으로 생긴다'
);

-- viewer 멤버를 직접 들인다 (입장 승인 흐름은 이 테스트의 관심사가 아니다)
insert into public.room_members (room_id, user_id, role, color)
values ((select a from t_rooms), '00000000-0000-0000-0000-0000000000a2', 'viewer', 'viewer-test');

-- ─────────────────────────────────────────────
-- 3. touch_room
-- ─────────────────────────────────────────────
select pg_temp.age_room((select a from t_rooms), interval '5 minutes');

select pg_temp.login('00000000-0000-0000-0000-0000000000a2');
select is(public.touch_room((select a from t_rooms)), true, 'viewer 멤버의 touch_room 은 true');
reset role;

select ok(
  (select last_active_at > now() - interval '5 seconds' from private.room_activity where room_id = (select a from t_rooms)),
  'viewer 의 신호로도 활동 시각이 갱신된다'
);

-- throttle(30초) 안의 신호는 쓰지 않는다
select pg_temp.age_room((select a from t_rooms), interval '10 seconds');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select is(public.touch_room((select a from t_rooms)), true, 'throttle 안에서도 멤버면 true');
reset role;
select ok(
  (select last_active_at < now() - interval '9 seconds' from private.room_activity where room_id = (select a from t_rooms)),
  'throttle(30초) 안의 신호는 활동 시각을 바꾸지 않는다'
);

-- 멤버가 아니면 거부하고 기록하지 않는다
select pg_temp.age_room((select a from t_rooms), interval '5 minutes');
select pg_temp.login('00000000-0000-0000-0000-0000000000a3');
select is(public.touch_room((select a from t_rooms)), false, '멤버가 아닌 사용자의 touch_room 은 false');
reset role;
select ok(
  (select last_active_at < now() - interval '4 minutes' from private.room_activity where room_id = (select a from t_rooms)),
  '멤버가 아닌 사용자의 신호는 기록되지 않는다'
);

-- 게스트(익명) 멤버도 방을 살려 둔다
insert into public.room_members (room_id, user_id, role, color)
values ((select a from t_rooms), '00000000-0000-0000-0000-0000000000a4', 'editor', 'guest-test');
select pg_temp.login('00000000-0000-0000-0000-0000000000a4');
select is(public.touch_room((select a from t_rooms)), true, '게스트 멤버의 touch_room 은 true');
reset role;
select ok(
  (select last_active_at > now() - interval '5 seconds' from private.room_activity where room_id = (select a from t_rooms)),
  '게스트의 신호로도 활동 시각이 갱신된다'
);

-- 활동 행이 없어도(백필 누락) touch_room 이 만들어 준다
delete from private.room_activity where room_id = (select b from t_rooms);
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select is(public.touch_room((select b from t_rooms)), true, '활동 행이 없는 방의 touch_room 은 true');
reset role;
select isnt_empty(
  $$select 1 from private.room_activity where room_id = (select b from t_rooms)$$,
  '활동 행이 없던 방에 touch_room 이 행을 만든다'
);

-- ─────────────────────────────────────────────
-- 4. touch_room_owner 도 활동으로 센다
-- ─────────────────────────────────────────────
select pg_temp.age_room((select c from t_rooms), interval '5 minutes');
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select is(public.touch_room_owner((select c from t_rooms)), true, '방장의 touch_room_owner 는 true');
reset role;
select ok(
  (select last_active_at > now() - interval '5 seconds' from private.room_activity where room_id = (select c from t_rooms)),
  '방장 heartbeat 도 활동 시각을 갱신한다'
);

-- ─────────────────────────────────────────────
-- 5. cleanup_idle_rooms
--   a : 11분 유휴 → 삭제 (멤버 · 초대 · heartbeat · 활동 행 cascade 확인)
--   b : 9분 유휴  → 유지
--   c : 활동 행 없음 + 오래전 생성 → 삭제
--   d : 활동 행 없음 + 방금 생성   → 유지
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
create temp table t_rooms2 as select public.create_room('idle-d', 9) as d;
reset role;

grant select on t_rooms2 to authenticated, anon;

select pg_temp.age_room((select a from t_rooms), interval '11 minutes');
select pg_temp.age_room((select b from t_rooms), interval '9 minutes');
delete from private.room_activity where room_id in ((select c from t_rooms), (select d from t_rooms2));
update public.rooms set created_at = now() - interval '1 day' where id = (select c from t_rooms);

-- 이 테스트 밖에서 생긴 로컬 방이 결과에 섞이지 않도록 다른 방은 모두 최근 활동으로 둔다
update private.room_activity set last_active_at = now()
 where room_id not in ((select a from t_rooms), (select b from t_rooms));
insert into private.room_activity (room_id, last_active_at)
select id, now() from public.rooms
 where id not in ((select c from t_rooms), (select d from t_rooms2))
on conflict (room_id) do nothing;

select is(private.cleanup_idle_rooms(), 2, '유휴 방 두 개(a · c)를 지운다');

select is(pg_temp.room_exists((select a from t_rooms)), false, '11분 유휴 방은 지워진다');
select is(pg_temp.room_exists((select b from t_rooms)), true,  '9분 유휴 방은 남는다');
select is(pg_temp.room_exists((select c from t_rooms)), false, '활동 행이 없으면 생성 시각으로 판정해 지운다');
select is(pg_temp.room_exists((select d from t_rooms2)), true, '활동 행이 없어도 방금 만든 방은 남는다');

select is_empty(
  $$select 1 from public.room_members where room_id = (select a from t_rooms)
    union all select 1 from public.room_invites where room_id = (select a from t_rooms)
    union all select 1 from private.room_owner_heartbeats where room_id = (select a from t_rooms)
    union all select 1 from private.room_activity where room_id = (select a from t_rooms)$$,
  '지운 방의 멤버 · 초대 · heartbeat · 활동 행이 함께 사라진다'
);

select is(private.cleanup_idle_rooms(), 0, '지울 방이 없으면 0');

-- p_limit : 오래된 방부터 정해진 수만 지운다
select pg_temp.age_room((select b from t_rooms), interval '30 minutes');
select pg_temp.age_room((select d from t_rooms2), interval '20 minutes');
select is(private.cleanup_idle_rooms(1), 1, 'p_limit 만큼만 지운다');
select is(pg_temp.room_exists((select b from t_rooms)), false, '가장 오래 유휴인 방부터 지운다');
select is(pg_temp.room_exists((select d from t_rooms2)), true,  '한도를 넘는 방은 다음 실행으로 미룬다');

-- ─────────────────────────────────────────────
-- 6. 권한
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000a1');
select throws_ok(
  'select private.cleanup_idle_rooms()',
  '42501',
  null,
  '로그인 사용자는 정리 함수를 직접 부를 수 없다'
);
select throws_ok(
  'select * from private.room_activity',
  '42501',
  null,
  '로그인 사용자는 활동 테이블을 읽을 수 없다'
);
reset role;

set local role anon;
select throws_ok(
  format('select public.touch_room(%L)', (select d from t_rooms2)),
  '42501',
  null,
  'anon 은 touch_room 을 부를 수 없다'
);
reset role;

select * from finish();
rollback;
