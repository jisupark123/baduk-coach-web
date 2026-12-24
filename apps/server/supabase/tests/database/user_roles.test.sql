-- 회원 역할과 관리자 전용 기능 (user_roles · private.has_role · admin_list_rooms · admin_delete_room)
--   판정: 본인 역할만 보이는가. 스스로 관리자가 될 수 없는가. 관리자만 모든 방을 보고 지울 수 있는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(15);

insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000f1', 'role-admin@next-hansu.test', '{"name":"관리자"}', false),
  ('00000000-0000-0000-0000-0000000000f2', 'role-user@next-hansu.test',  '{"name":"회원"}',   false);
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000f1', 'admin');
insert into public.rooms (id, owner_id, board_size) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f2', 13);

-- 호출자를 authenticated 역할의 해당 사용자로 바꾼다. 되돌릴 때는 reset role
create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end; $$;

-- ─────────────────────────────────────────────
-- 1. 로그인하지 않은 방문자
-- ─────────────────────────────────────────────
set local role anon;
select throws_ok($$select * from public.user_roles$$, '42501', null, '방문자는 역할을 볼 수 없다');
select throws_ok($$select * from public.admin_list_rooms()$$, '42501', null, '방문자는 방 목록을 부를 수 없다');
select throws_ok(
  $$select public.admin_delete_room('00000000-0000-0000-0000-0000000000a1')$$, '42501', null, '방문자는 방을 지울 수 없다'
);
reset role;

-- ─────────────────────────────────────────────
-- 2. 일반 회원
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000f2');
select is(private.has_role('admin'), false, '역할 행이 없으면 관리자가 아니다');
select is_empty($$select 1 from public.user_roles$$, '다른 사람의 역할은 보이지 않는다');
select throws_ok(
  $$insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000f2', 'admin')$$,
  '42501', null, '스스로 관리자가 될 수 없다'
);
select throws_ok(
  $$update public.user_roles set user_id = '00000000-0000-0000-0000-0000000000f2'$$, '42501', null, '역할을 옮길 수 없다'
);
select throws_ok($$select * from public.admin_list_rooms()$$, '42501', 'admin_required', '일반 회원은 방 목록을 볼 수 없다');
select throws_ok(
  $$select public.admin_delete_room('00000000-0000-0000-0000-0000000000a1')$$,
  '42501', 'admin_required', '일반 회원은 관리자 함수로 방을 지울 수 없다'
);
reset role;

-- ─────────────────────────────────────────────
-- 3. 관리자
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000f1');
select results_eq('select role from public.user_roles', $$values ('admin'::public.app_role)$$, '본인 역할은 보인다');
select results_eq(
  $$select owner_nickname, board_size, is_member from public.admin_list_rooms()
     where id = '00000000-0000-0000-0000-0000000000a1'$$,
  $$values ('회원', 13, false)$$, '관리자는 멤버가 아닌 방도 목록에서 본다'
);
select is_empty(
  $$select 1 from public.rooms where id = '00000000-0000-0000-0000-0000000000a1'$$,
  '방 안의 내용은 관리자에게도 열리지 않는다'
);
select is(public.admin_delete_room('00000000-0000-0000-0000-0000000000a1'), true, '관리자는 방을 지운다');
select is(public.admin_delete_room('00000000-0000-0000-0000-0000000000a1'), false, '이미 없는 방이면 false');
reset role;
select is_empty(
  $$select 1 from public.rooms where id = '00000000-0000-0000-0000-0000000000a1'$$, '지운 방은 남지 않는다'
);

select * from finish();
rollback;
