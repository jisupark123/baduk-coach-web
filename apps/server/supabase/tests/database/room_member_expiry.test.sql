-- 떠난 참가자 정리 (20261209180000_room_member_expiry.sql)
--   판정: 멤버 단위 활동 신호가 기록되는가, 신호가 member_grace 이상 끊긴 멤버만 내보내지는가, 방장도 같은
--   규칙으로 넘어가는가, 내보내진 사람만 초대 링크 없이 재입장을 요청할 수 있는가, 권한이 막혀 있는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(47);

-- ─────────────────────────────────────────────
-- 준비 : 사용자 · 로그인 흉내
-- ─────────────────────────────────────────────
insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000b1', 'exp-owner@next-hansu.test', '{"name":"방장"}',   false),
  ('00000000-0000-0000-0000-0000000000b2', 'exp-b@next-hansu.test',     '{"name":"참가자B"}', false),
  ('00000000-0000-0000-0000-0000000000b3', 'exp-c@next-hansu.test',     '{"name":"참가자C"}', false),
  ('00000000-0000-0000-0000-0000000000b4', 'exp-d@next-hansu.test',     '{"name":"관전D"}',  false),
  ('00000000-0000-0000-0000-0000000000b5', 'exp-out@next-hansu.test',   '{"name":"외부"}',   false);

-- 호출자를 authenticated 역할의 해당 사용자로 바꾼다. 되돌릴 때는 reset role
create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end; $$;

-- 멤버의 마지막 활동을 과거로 돌린다 (postgres 로 호출)
create function pg_temp.age_member(p_room uuid, p_user uuid, p_age interval) returns void language sql as $$
  update private.room_member_activity set last_seen_at = now() - p_age where room_id = p_room and user_id = p_user;
$$;

create function pg_temp.seen_ago(p_room uuid, p_user uuid) returns interval language sql as $$
  select now() - last_seen_at from private.room_member_activity where room_id = p_room and user_id = p_user;
$$;

create function pg_temp.is_member(p_room uuid, p_user uuid) returns boolean language sql as $$
  select exists (select 1 from public.room_members where room_id = p_room and user_id = p_user);
$$;

create function pg_temp.owner_of(p_room uuid) returns uuid language sql as $$
  select owner_id from public.rooms where id = p_room;
$$;

-- 이 테스트 밖에서 생긴 로컬 방의 멤버가 결과에 섞이지 않도록 모두 방금 활동한 것으로 둔다
update private.room_member_activity set last_seen_at = now();
insert into private.room_member_activity (room_id, user_id, last_seen_at)
select room_id, user_id, now() from public.room_members
on conflict (room_id, user_id) do nothing;

-- ─────────────────────────────────────────────
-- 1. 구성
-- ─────────────────────────────────────────────
select has_table('private', 'room_member_activity', '멤버 활동 테이블이 있다');
select has_table('private', 'room_member_expirations', '만료 기록 테이블이 있다');
select is(private.member_grace(), interval '5 minutes', '멤버 유예 시간은 5분');
select is(
  (select schedule from cron.job where jobname = 'expire-idle-members'),
  '* * * * *',
  '멤버 정리 작업이 1분마다 예약돼 있다'
);
select is(
  (select command from cron.job where jobname = 'expire-idle-members'),
  'select private.expire_idle_members()',
  '멤버 정리 작업은 expire_idle_members 를 부른다'
);
select hasnt_function('public', 'claim_room_ownership', '90초 승계 RPC 는 없다');
select hasnt_function('public', 'touch_room_owner', '방장 heartbeat RPC 는 없다');
select hasnt_table('private', 'room_owner_heartbeats', '방장 heartbeat 테이블은 없다');

-- ─────────────────────────────────────────────
-- 2. 멤버가 되면 활동 행이 생긴다
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
create temp table t_rooms as
  select public.create_room('exp-a', 9) as a,
         public.create_room('exp-b', 9) as b;
reset role;

grant select on t_rooms to authenticated, anon;

select ok(
  pg_temp.seen_ago((select a from t_rooms), '00000000-0000-0000-0000-0000000000b1') < interval '5 seconds',
  '방을 만들면 방장의 멤버 활동 행이 지금 시각으로 생긴다'
);

-- 참가자를 직접 들인다 (입장 승인 흐름은 아래 재입장에서 따로 본다). 입장 순서: B → C → D
insert into public.room_members (room_id, user_id, role, color, joined_at) values
  ((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2', 'editor', 'exp-b', now() + interval '1 second'),
  ((select a from t_rooms), '00000000-0000-0000-0000-0000000000b3', 'editor', 'exp-c', now() + interval '2 seconds'),
  ((select a from t_rooms), '00000000-0000-0000-0000-0000000000b4', 'viewer', 'exp-d', now() + interval '3 seconds');

select ok(
  pg_temp.seen_ago((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2') < interval '5 seconds',
  '멤버로 들어오면 활동 행이 지금 시각으로 생긴다'
);

-- ─────────────────────────────────────────────
-- 3. touch_room 이 멤버 활동을 기록한다
-- ─────────────────────────────────────────────
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2', interval '3 minutes');
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b3', interval '3 minutes');

select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select is(public.touch_room((select a from t_rooms)), true, '멤버의 touch_room 은 true');
reset role;

select ok(
  pg_temp.seen_ago((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2') < interval '5 seconds',
  '신호를 보낸 멤버의 활동 시각이 갱신된다'
);
select ok(
  pg_temp.seen_ago((select a from t_rooms), '00000000-0000-0000-0000-0000000000b3') > interval '2 minutes',
  '다른 멤버의 활동 시각은 그대로다'
);

-- throttle(30초) 안의 신호는 쓰지 않는다
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2', interval '10 seconds');
select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select is(public.touch_room((select a from t_rooms)), true, 'throttle 안에서도 멤버면 true');
reset role;
select ok(
  pg_temp.seen_ago((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2') > interval '9 seconds',
  'throttle(30초) 안의 신호는 멤버 활동 시각을 바꾸지 않는다'
);

-- 멤버가 아니면 활동 행이 생기지 않는다
select pg_temp.login('00000000-0000-0000-0000-0000000000b5');
select is(public.touch_room((select a from t_rooms)), false, '멤버가 아닌 사용자의 touch_room 은 false');
reset role;
select is_empty(
  $$select 1 from private.room_member_activity where user_id = '00000000-0000-0000-0000-0000000000b5'$$,
  '멤버가 아닌 사용자의 활동 행은 생기지 않는다'
);

-- ─────────────────────────────────────────────
-- 4. expire_idle_members — 일반 멤버
--   B : 4분 → 유지 (유예 안)
--   C : 6분 → 내보냄
-- ─────────────────────────────────────────────
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2', interval '4 minutes');
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b3', interval '6 minutes');

select is(private.expire_idle_members(), 1, '유예가 지난 멤버 한 명(C)을 내보낸다');

select is(pg_temp.is_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2'), true,  '4분 끊긴 멤버는 남는다');
select is(pg_temp.is_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b3'), false, '6분 끊긴 멤버는 내보내진다');
select is_empty(
  $$select 1 from private.room_member_activity where user_id = '00000000-0000-0000-0000-0000000000b3'$$,
  '내보내진 멤버의 활동 행도 사라진다'
);
select is(private.expire_idle_members(), 0, '내보낼 멤버가 없으면 0');

-- ─────────────────────────────────────────────
-- 5. 재입장 요청
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000b3');
select is(public.is_expired_room_member((select a from t_rooms)), true, '내보내진 사람은 만료 상태로 확인된다');
select is_empty(
  $$select 1 from public.rooms where id = (select a from t_rooms)$$,
  '내보내진 사람에게 방은 보이지 않는다 (RLS)'
);
select is(
  public.request_room_rejoin((select a from t_rooms)) ->> 'status',
  'pending',
  '내보내진 사람은 초대 링크 없이 재입장을 요청할 수 있다'
);
select is(
  public.request_room_rejoin((select a from t_rooms)) ->> 'status',
  'pending',
  '다시 요청해도 대기 요청은 하나다'
);
reset role;

select is(
  (select count(*)::int from public.room_join_requests
    where room_id = (select a from t_rooms)
      and user_id = '00000000-0000-0000-0000-0000000000b3' and status = 'pending'),
  1,
  '대기 요청이 한 건 등록된다'
);

-- 만료 기록이 없는 사람(외부인 · 방을 모르는 사람)은 방 ID 만으로 요청할 수 없다
select pg_temp.login('00000000-0000-0000-0000-0000000000b5');
select is(public.is_expired_room_member((select a from t_rooms)), false, '외부인은 만료 상태가 아니다');
select throws_ok(
  format('select public.request_room_rejoin(%L)', (select a from t_rooms)),
  'P0001',
  'forbidden',
  '만료 기록이 없으면 재입장을 요청할 수 없다'
);
reset role;

-- 방장이 승인하면 다시 멤버가 되고 만료 기록이 지워진다
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select is(
  public.approve_join_request(
    (select id from public.room_join_requests
      where room_id = (select a from t_rooms)
        and user_id = '00000000-0000-0000-0000-0000000000b3' and status = 'pending')
  ),
  true,
  '방장이 재입장 요청을 승인한다'
);
reset role;

select is(pg_temp.is_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b3'), true, '승인되면 다시 멤버가 된다');
select is_empty(
  $$select 1 from private.room_member_expirations where user_id = '00000000-0000-0000-0000-0000000000b3'$$,
  '다시 멤버가 되면 만료 기록이 지워진다'
);

select pg_temp.login('00000000-0000-0000-0000-0000000000b3');
select is(
  public.request_room_rejoin((select a from t_rooms)) ->> 'status',
  'joined',
  '이미 멤버면 joined 를 돌려준다'
);
reset role;

-- ─────────────────────────────────────────────
-- 6. 방장도 같은 유예를 따른다
--   방 a : 방장 6분 · B 3분(유예 안, 접속 창 밖) · C 방금(접속 중) · D(viewer) 방금
--          → 접속 중인 editor C 가 방장이 되고 이전 방장은 내보내진다
-- ─────────────────────────────────────────────
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b1', interval '4 minutes');
select is(private.expire_idle_members(), 0, '4분 끊긴 방장은 그대로다');
select is(pg_temp.owner_of((select a from t_rooms)), '00000000-0000-0000-0000-0000000000b1'::uuid, '유예 안에서는 방장이 바뀌지 않는다');

select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b1', interval '6 minutes');
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2', interval '3 minutes');

select is(private.expire_idle_members(), 1, '유예가 지난 방장을 내보낸다');
select is(
  pg_temp.owner_of((select a from t_rooms)),
  '00000000-0000-0000-0000-0000000000b3'::uuid,
  '먼저 들어온 B 보다 접속 중인 editor C 가 방장이 된다 (viewer D 보다도 먼저)'
);
select is(pg_temp.is_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b1'), false, '이전 방장은 내보내진다');

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select is(public.is_expired_room_member((select a from t_rooms)), true, '이전 방장도 재입장을 요청할 수 있는 상태다');
reset role;

-- 접속 중인 editor 가 없으면 유예 안의 멤버 중 editor → 입장 순으로 넘긴다
--   방장 C 6분 · B 3분 · D(viewer) 3분 → B
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b3', interval '6 minutes');
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b4', interval '3 minutes');
select is(private.expire_idle_members(), 1, '다음 방장(C)도 유예가 지나면 내보낸다');
select is(
  pg_temp.owner_of((select a from t_rooms)),
  '00000000-0000-0000-0000-0000000000b2'::uuid,
  '접속 중인 사람이 없으면 viewer 보다 editor 에게 넘긴다'
);

-- 넘길 사람이 없으면 방장을 그대로 둔다 (방 b : 방장 혼자)
select pg_temp.age_member((select b from t_rooms), '00000000-0000-0000-0000-0000000000b1', interval '6 minutes');
select is(private.expire_idle_members(), 0, '혼자 남은 방장은 내보내지 않는다');
select is(pg_temp.is_member((select b from t_rooms), '00000000-0000-0000-0000-0000000000b1'), true, '방장 없는 방을 만들지 않는다');

-- 모두 유예가 지난 방 — 방장만 남기고 나머지를 내보낸다
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b2', interval '6 minutes');
select pg_temp.age_member((select a from t_rooms), '00000000-0000-0000-0000-0000000000b4', interval '6 minutes');
select is(private.expire_idle_members(), 1, '모두 떠난 방은 방장만 남는다');
select is(pg_temp.owner_of((select a from t_rooms)), '00000000-0000-0000-0000-0000000000b2'::uuid, '넘길 사람이 없으면 방장이 유지된다');

-- ─────────────────────────────────────────────
-- 7. 권한
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select throws_ok(
  'select private.expire_idle_members()',
  '42501',
  null,
  '로그인 사용자는 정리 함수를 직접 부를 수 없다'
);
reset role;

set local role anon;
select throws_ok(
  format('select public.request_room_rejoin(%L)', (select b from t_rooms)),
  '42501',
  null,
  'anon 은 request_room_rejoin 을 부를 수 없다'
);
reset role;

select * from finish();
rollback;
