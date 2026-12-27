-- 방문 기록의 하루 요약 (analytics_daily_summary)
--   판정: 그날의 운영 손님만 세는가. 넣은 값이 Slack 의 명령으로 읽히지 않는가. 웹훅 주소가 있을 때만 보내는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다 — 보내기로 한 요청도 나가지 않는다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

create function pg_temp.visit(source text, env text, internal boolean, at timestamptz) returns void language sql as $$
  insert into private.analytics_events (id, visit_id, kind, path, props, client_at, app_env, device, is_internal, received_at)
  values (gen_random_uuid(), gen_random_uuid(), 'visit_started', '/', jsonb_build_object('utm_source', source), at, env, 'desktop', internal, at);
$$;

-- 2001-02-03 (한국 시간)의 처음과 끝
select pg_temp.visit('src-first', 'production', false, '2001-02-02T15:00:00Z');
select pg_temp.visit('<!channel>' || chr(10) || '&', 'production', false, '2001-02-03T14:59:59Z');
select pg_temp.visit('src-before', 'production', false, '2001-02-02T14:59:59Z');
select pg_temp.visit('src-after', 'production', false, '2001-02-03T15:00:00Z');
select pg_temp.visit('src-dev', 'development', false, '2001-02-03T00:00:00Z');
select pg_temp.visit('src-internal', 'production', true, '2001-02-03T00:00:00Z');

-- 방문 도중에 관리자로 밝혀진 방문
insert into private.analytics_events (id, visit_id, kind, path, props, client_at, app_env, device, is_internal, received_at)
select gen_random_uuid(), '00000000-0000-4000-8000-000000000001', kind, '/', '{"utm_source": "src-admin"}', now(), 'production', 'desktop',
       internal, '2001-02-03T00:00:00Z'
from (values ('visit_started', false), ('page_left', true)) as t (kind, internal);

insert into private.report_launch_alerts (phone, plan_id, reports, sgf, is_internal, agreed_at) values
  ('01000000001', 'report', 4, '(;SZ[9])', false, '2001-02-03T00:00:00Z'),
  ('01000000002', 'report', 4, '(;SZ[9])', true, '2001-02-03T00:00:00Z');

create temp table summary as select private.analytics_daily_summary('2001-02-03') as body;

select matches(body, 'src-first 1', '그날 0시의 방문을 센다') from summary;
select doesnt_match(body, 'src-(before|after|dev|internal)', '다른 날, 시험 기록, 운영자는 세지 않는다') from summary;
select doesnt_match(body, 'src-admin', '도중에 관리자로 밝혀진 방문은 앞의 기록도 세지 않는다') from summary;
select matches(body, '출시 알림 1\M', '관리자의 출시 알림 신청은 세지 않는다') from summary;
select matches(body, '&lt;!channel&gt; &amp; 1', '넣은 값의 특수 문자를 막고 한 줄로 만든다') from summary;
select isnt(private.analytics_daily_summary('2001-02-10'), null, '방문이 없는 날도 본문이 있다');

set local role authenticated;
select throws_ok($$select private.analytics_daily_summary('2001-02-03')$$, '42501', null, '회원은 요약을 볼 수 없다');
reset role;

delete from vault.secrets where name = 'event_log_slack_webhook';
delete from net.http_request_queue;
select private.send_analytics_daily_summary();
select is_empty($$select 1 from net.http_request_queue$$, '웹훅 주소가 없으면 보내지 않는다');

select vault.create_secret('http://localhost:9/pgtap', 'event_log_slack_webhook');
select private.send_analytics_daily_summary();
select results_eq(
  $$select url from net.http_request_queue$$, array['http://localhost:9/pgtap'], '웹훅 주소로 한 번 보낸다'
);
select isnt_empty(
  $$select 1 from cron.job where jobname = 'send-analytics-daily-summary'$$, '매일 보내도록 예약돼 있다'
);

select * from finish();
rollback;
