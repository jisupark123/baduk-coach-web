-- SGF 적재 (load_sgf_game — 20261209160000_sgf_load_last_move.sql)
--   판정: 적재하면 수순이 통째로 바뀌고, 재생 위치가 기보의 마지막 수에 놓이며, 보기 전용 · 놓아보기 해제가 함께
--   일어나는가. 방장만 적재할 수 있고, 같은 요청을 두 번 적재할 수 없는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

-- ─────────────────────────────────────────────
-- 준비 : 사용자 · 로그인 흉내
-- ─────────────────────────────────────────────
insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000b1', 'sgf-owner@next-hansu.test',  '{"name":"방장"}', false),
  ('00000000-0000-0000-0000-0000000000b2', 'sgf-editor@next-hansu.test', '{"name":"참가"}', false);

-- 호출자를 authenticated 역할의 해당 사용자로 바꾼다. 되돌릴 때는 reset role
create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end; $$;

select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
create temp table t_room as select public.create_room('sgf-load', 9) as id;
reset role;

grant select on t_room to authenticated;

insert into public.room_members (room_id, user_id, role, color)
values ((select id from t_room), '00000000-0000-0000-0000-0000000000b2', 'editor', 'editor-test');

-- 이전 기보 2수가 있고, 5수째를 보고 있던 것처럼 재생 위치를 어긋나게 둔다 (적재가 덮어써야 한다)
insert into public.board_ops (room_id, seq, actor_id, kind, payload) values
  ((select id from t_room), 1, '00000000-0000-0000-0000-0000000000b1', 'play', '{"y":0,"x":0,"stone":"BLACK"}'),
  ((select id from t_room), 2, '00000000-0000-0000-0000-0000000000b1', 'play', '{"y":0,"x":1,"stone":"WHITE"}');

create temp table t_request as
  with ins as (
    insert into public.room_upload_requests (room_id, requester_id, file_name, sgf_content)
    values ((select id from t_room), '00000000-0000-0000-0000-0000000000b1', 'game.sgf', '(;GM[1]SZ[9];B[cc];W[gg];B[];W[cg])')
    returning id
  )
  select id from ins;

grant select on t_request to authenticated;

-- 3수 + 패스 1수
create function pg_temp.ops() returns jsonb language sql as $$
  select '[
    {"kind":"play","payload":{"y":2,"x":2,"stone":"BLACK"}},
    {"kind":"play","payload":{"y":6,"x":6,"stone":"WHITE"}},
    {"kind":"pass","payload":{"stone":"BLACK"}},
    {"kind":"play","payload":{"y":6,"x":2,"stone":"WHITE"}}
  ]'::jsonb;
$$;

-- ─────────────────────────────────────────────
-- 1. 권한
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000b2');
select throws_ok(
  $$select public.load_sgf_game((select id from t_room), (select id from t_request), pg_temp.ops(), '{}'::jsonb)$$,
  'forbidden',
  '방장이 아니면 적재할 수 없다'
);
reset role;

-- ─────────────────────────────────────────────
-- 2. 적재
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select is(
  public.load_sgf_game((select id from t_room), (select id from t_request), pg_temp.ops(), '{"total_moves":4}'::jsonb),
  '{"total": 4}'::jsonb,
  '적재한 수의 개수를 돌려준다'
);
reset role;

select is(
  (select count(*)::int from public.board_ops where room_id = (select id from t_room)),
  4,
  '이전 수순이 지워지고 새 기보의 수순만 남는다'
);
select is(
  (select payload from public.board_ops where room_id = (select id from t_room) and seq = 3),
  '{"stone":"BLACK"}'::jsonb,
  '수순은 넘긴 순서대로 seq 가 매겨진다'
);
select is(
  (select view_index from public.rooms where id = (select id from t_room)),
  4,
  '재생 위치가 기보의 마지막 수에 놓인다'
);
select is(
  (select edit_mode from public.rooms where id = (select id from t_room)),
  false,
  '불러온 기보는 보기 전용으로 시작한다'
);
select ok(
  (select variation_session_id is null and variation_view_index = 0 from public.rooms where id = (select id from t_room)),
  '놓아보기가 해제된다'
);
select is(
  (select sgf_meta from public.rooms where id = (select id from t_room)),
  '{"total_moves":4}'::jsonb,
  '기보 메타가 저장된다'
);
select is(
  (select status from public.room_upload_requests where id = (select id from t_request)),
  'approved',
  '업로드 요청이 승인 처리된다'
);

-- ─────────────────────────────────────────────
-- 3. 중복 적재
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000b1');
select throws_ok(
  $$select public.load_sgf_game((select id from t_room), (select id from t_request), pg_temp.ops(), '{}'::jsonb)$$,
  'not_pending',
  '이미 처리된 요청은 다시 적재할 수 없다'
);
reset role;

select * from finish();
rollback;
