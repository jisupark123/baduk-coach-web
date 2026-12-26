-- 기보 리포트 수요 기록 (report_demand_events)
--   판정: 방문자가 단계를 남길 수만 있고 읽지는 못하는가. 같은 단계는 한 번만 세는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

set local role anon;
select lives_ok(
  $$insert into public.report_demand_events (visit_id, plan_id, reports, step)
    values ('00000000-0000-0000-0000-0000000000f1', 'report', 4, 'open')$$,
  '방문자는 단계를 남길 수 있다'
);
select throws_ok(
  $$insert into public.report_demand_events (visit_id, plan_id, reports, step)
    values ('00000000-0000-0000-0000-0000000000f1', 'report', 4, 'open')$$,
  '23505', null, '한 방문의 같은 단계는 한 번만 남는다'
);
select throws_ok(
  $$insert into public.report_demand_events (visit_id, plan_id, reports, step)
    values ('00000000-0000-0000-0000-0000000000f1', 'report', 4, 'x')$$,
  '23514', null, '정한 단계만 남길 수 있다'
);
select throws_ok($$select * from public.report_demand_events$$, '42501', null, '방문자는 읽을 수 없다');
reset role;

set local role authenticated;
select throws_ok($$select * from public.report_demand_events$$, '42501', null, '로그인한 회원도 읽을 수 없다');
reset role;

select * from finish();
rollback;
