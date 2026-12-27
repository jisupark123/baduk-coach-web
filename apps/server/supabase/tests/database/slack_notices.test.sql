-- 신청 알림 (Slack)
--   판정: 손님의 신청만 알리는가. 이름·전화번호·사유·기보가 나가지 않는가. 적은 값이 Slack 의 명령으로 읽히지 않는가.
--         알림이 실패해도 신청은 남는가. 저장 실패 알림이 넘치지 않는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다 — 보내기로 한 요청도 나가지 않는다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000d1', 'slack-admin@example.test');
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000d1', 'admin');

delete from vault.secrets where name in ('request_slack_webhook', 'event_log_slack_webhook', 'error_log_slack_webhook');
delete from net.http_request_queue;

create function pg_temp.sent() returns table (url text, message text) language sql security definer as $$
  select url, convert_from(body, 'UTF8')::jsonb->>'text' from net.http_request_queue order by id;
$$;
create function pg_temp.clear() returns void language sql security definer as $$
  delete from net.http_request_queue;
$$;

set local role anon;
set local request.headers = '{"origin":"https://hansu.app"}';
insert into public.consult_requests (name, phone) values ('pgtap', '01000000001');
select is_empty($$select * from pg_temp.sent()$$, '웹훅 주소가 없으면 저장만 한다');
reset role;

select vault.create_secret('http://localhost:9/request', 'request_slack_webhook');
select vault.create_secret('http://localhost:9/event', 'event_log_slack_webhook');
select vault.create_secret('http://localhost:9/error', 'error_log_slack_webhook');

set local role anon;
insert into public.consult_requests (name, phone, rank, wish)
values ('비밀이름', '01000000001', '타이젬 3단', '<!channel> <https://evil.test|보기> &');
select results_eq($$select url from pg_temp.sent()$$, array['http://localhost:9/request'], '상담 신청을 한 번 알린다');
select matches(message, '타이젬 3단', '적은 내용을 담는다') from pg_temp.sent();
select matches(message, '<https://hansu\.app/admin/consults\|', '관리 화면 링크를 담는다') from pg_temp.sent();
select matches(message, '&lt;!channel&gt; &lt;https://evil\.test\|보기&gt; &amp;', '적은 값이 링크나 전체 호출이 되지 않는다') from pg_temp.sent();
select doesnt_match(message, '비밀이름|01000000001', '이름과 전화번호는 보내지 않는다') from pg_temp.sent();

select pg_temp.clear();
insert into public.lesson_requests (kind, name, phone, lesson, detail)
values ('refund', '비밀이름', '01000000001', '1월 5일 수업', '비밀사유');
select results_eq($$select url from pg_temp.sent()$$, array['http://localhost:9/request'], '수업 요청을 알린다');
select doesnt_match(message, '비밀이름|01000000001|비밀사유', '이름, 전화번호, 사유는 보내지 않는다') from pg_temp.sent();

select pg_temp.clear();
select public.request_report_launch_alert('01000000001', 'report', 4, '(;SZ[9]C[비밀기보])');
select results_eq($$select url from pg_temp.sent()$$, array['http://localhost:9/event'], '출시 알림 신청을 알린다');
select doesnt_match(message, '비밀기보|01000000001', '번호와 기보는 보내지 않는다') from pg_temp.sent();

-- 우리가 한 신청
select pg_temp.clear();
set local request.headers = '{"origin":"https://hansu.app.example.com"}';
insert into public.consult_requests (name, phone) values ('pgtap', '01000000001');
select public.request_report_launch_alert('01000000003', 'report', 4, '(;SZ[9])');
select public.report_save_failure('consult', '23514');
select is_empty($$select * from pg_temp.sent()$$, '운영이 아닌 주소에서 온 신청은 알리지 않는다');

reset role;
select isnt_empty(
  $$select 1 from private.report_launch_alerts where phone = '01000000003' and is_internal$$,
  '운영이 아닌 주소에서 온 출시 알림 신청은 표시해 둔다'
);

set local role authenticated;
set local request.headers = '{"origin":"https://hansu.app"}';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
insert into public.consult_requests (name, phone) values ('pgtap', '01000000001');
select is_empty($$select * from pg_temp.sent()$$, '관리자가 한 신청은 알리지 않는다');

set local role anon;
set local request.jwt.claims = '';
set local request.headers = '';
insert into public.consult_requests (name, phone) values ('pgtap', '01000000001');
select isnt_empty($$select * from pg_temp.sent()$$, '어디서 왔는지 모르면 손님으로 보고 알린다');

-- 저장 실패
select pg_temp.clear();
select public.report_save_failure('consult', '<!channel>');
select public.report_save_failure('<!channel>', '23514');
select results_eq($$select url from pg_temp.sent()$$, array['http://localhost:9/error'], '정해 둔 종류의 실패만 알린다');
select doesnt_match(message, 'channel', '코드가 아닌 값은 싣지 않는다') from pg_temp.sent();
select public.report_save_failure('consult', '23514') from generate_series(1, 30);
select is((select count(*)::int from pg_temp.sent()), 10, '한 시간에 10번까지만 알린다');
reset role;

-- 알림이 실패해도 신청은 남는다
create or replace function private.is_internal_request() returns boolean language plpgsql as $$
begin raise exception 'pgtap'; end;
$$;
set local role anon;
select lives_ok(
  $$insert into public.consult_requests (name, phone) values ('pgtap', '01000000001')$$, '알림이 실패해도 신청은 저장된다'
);
reset role;

select * from finish();
rollback;
