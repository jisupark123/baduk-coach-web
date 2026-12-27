-- 기보 리포트 출시 안내 전화번호 (report_launch_alerts)
--   판정: 방문자가 번호를 남길 수만 있고 읽지는 못하는가. 신청마다 기보가 남는가. 기간이 지나면 지워지는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(9);

set local role anon;
select lives_ok(
  $$select public.request_report_launch_alert('01000000001', 'report', 4, '(;SZ[9])', false)$$,
  '방문자는 번호를 남길 수 있다'
);
select lives_ok(
  $$select public.request_report_launch_alert('01000000001', 'report', 8, '(;SZ[13])', false)$$,
  '이미 남긴 번호로도 다시 신청할 수 있다'
);
select throws_ok(
  $$select public.request_report_launch_alert('02-123-4567', 'report', 4, '(;SZ[9])', false)$$,
  '23514', null, '휴대폰 번호 모양만 남길 수 있다'
);
select throws_ok(
  $$select public.request_report_launch_alert('01000000001', 'report', 4, null, false)$$,
  '23514', null, '기보 없이는 신청할 수 없다'
);
select throws_ok($$select * from private.report_launch_alerts$$, '42501', null, '방문자는 읽을 수 없다');
reset role;

set local role authenticated;
select throws_ok($$select * from private.report_launch_alerts$$, '42501', null, '로그인한 회원도 읽을 수 없다');
reset role;

select results_eq(
  $$select reports, sgf from private.report_launch_alerts where phone = '01000000001' order by reports$$,
  $$values (4, '(;SZ[9])'), (8, '(;SZ[13])')$$, '신청마다 고른 상품과 기보가 남는다'
);

insert into private.report_launch_alerts (phone, plan_id, reports, agreed_at)
values ('01000000002', 'report', 4, now() - interval '6 months');
select private.purge_report_launch_alerts();

select is_empty(
  $$select 1 from private.report_launch_alerts where phone = '01000000002'$$, '6개월이 되면 지운다'
);
select isnt_empty(
  $$select 1 from private.report_launch_alerts where phone = '01000000001'$$, '기간이 남은 번호는 그대로 둔다'
);

select * from finish();
rollback;
