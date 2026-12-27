-- 수업 변경·취소·환불 요청 (lesson_requests)
--   판정: 방문자가 요청을 넣을 수만 있고 읽거나 지우지 못하는가. 관리자만 읽고 지우는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000d1', 'request-admin@example.test'),
  ('00000000-0000-0000-0000-0000000000d2', 'request-user@example.test');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000d1', 'admin');

set local role anon;
select lives_ok(
  $$insert into public.lesson_requests (kind, name, phone, lesson) values ('change', 'pgtap 요청', '01000000001', '수업')$$,
  '방문자는 요청할 수 있다'
);
select throws_ok(
  $$insert into public.lesson_requests (kind, name, phone, lesson) values ('other', 'pgtap 요청', '01000000001', '수업')$$,
  '23514', null, '정한 종류만 받는다'
);
select throws_ok(
  $$insert into public.lesson_requests (kind, name, phone, lesson) values ('change', 'pgtap 요청', '010-1234', '수업')$$,
  '23514', null, '전화번호 모양만 받는다'
);
select throws_ok(
  $$insert into public.lesson_requests (kind, name, phone, lesson) values ('change', 'pgtap 요청', '01000000001', ' ')$$,
  '23514', null, '어떤 수업인지는 비울 수 없다'
);
select throws_ok(
  $$insert into public.lesson_requests (kind, name, phone, lesson, created_at)
    values ('change', 'pgtap 요청', '01000000001', '수업', now())$$,
  '42501', null, '요청 시각은 정할 수 없다'
);
select throws_ok($$select * from public.lesson_requests$$, '42501', null, '방문자는 읽을 수 없다');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}';
select is_empty($$select 1 from public.lesson_requests$$, '일반 회원에게는 보이지 않는다');
select is_empty(
  $$delete from public.lesson_requests where name = 'pgtap 요청' returning 1$$, '일반 회원은 지우지 못한다'
);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
select isnt_empty($$select 1 from public.lesson_requests where name = 'pgtap 요청'$$, '관리자는 읽는다');
select isnt_empty(
  $$delete from public.lesson_requests where name = 'pgtap 요청' returning 1$$, '관리자는 지운다'
);
reset role;

select * from finish();
rollback;
