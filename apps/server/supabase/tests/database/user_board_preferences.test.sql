-- 반상 표시 설정 (user_board_preferences — 20261209140000 · 20261209170000_actor_colors_default_off.sql)
--   판정: 행을 처음 만들 때 바꾸지 않은 항목은 모두 꺼진 값으로 들어가는가. 본인 행만 보고 쓸 수 있는가.
--   클라이언트 기본값(src/features/rooms/api/queries.ts 의 DEFAULT_PREFERENCES)과 같아야 한다.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000c1', 'pref-me@next-hansu.test',    '{"name":"나"}',  false),
  ('00000000-0000-0000-0000-0000000000c2', 'pref-other@next-hansu.test', '{"name":"남"}', false);

-- 호출자를 authenticated 역할의 해당 사용자로 바꾼다. 되돌릴 때는 reset role
create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end; $$;

-- ─────────────────────────────────────────────
-- 1. 기본값
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000c1');
insert into public.user_board_preferences (user_id) values ('00000000-0000-0000-0000-0000000000c1');

select is(
  (select main_sequence_numbers from public.user_board_preferences),
  false,
  '원본 수순 표시는 기본으로 꺼져 있다'
);
select is(
  (select variation_sequence_numbers from public.user_board_preferences),
  false,
  '놓아보기 수순 표시는 기본으로 꺼져 있다'
);
select is(
  (select variation_actor_colors from public.user_board_preferences),
  false,
  '사용자 구분 테두리 표시는 기본으로 꺼져 있다'
);
reset role;

-- ─────────────────────────────────────────────
-- 2. 본인 행만
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000c2');
select is_empty(
  $$select 1 from public.user_board_preferences where user_id = '00000000-0000-0000-0000-0000000000c1'$$,
  '남의 설정은 보이지 않는다'
);
select throws_ok(
  $$insert into public.user_board_preferences (user_id) values ('00000000-0000-0000-0000-0000000000c1')$$,
  '42501',
  null,
  '남의 설정은 만들 수 없다'
);
reset role;

select * from finish();
rollback;
