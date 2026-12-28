-- 기보 리포트 (reports)
--   판정: 공개한 리포트만 방문자에게 보이는가. 관리자만 만들고 고치고 지울 수 있는가.
--         임시저장은 관리자만 보고, 게시할 때만 공개본이 바뀌는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values
  ('00000000-0000-0000-0000-0000000000d1', 'report-admin@next-hansu.test', '{"name":"관리자"}', false),
  ('00000000-0000-0000-0000-0000000000d2', 'report-other@next-hansu.test',  '{"name":"회원"}',   false);
insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000d1', 'admin');
insert into public.reports (id, title, sgf, is_published) values
  ('00000000-0000-0000-0000-0000000000e1', '공개', '(;SZ[9];B[cc])', true),
  ('00000000-0000-0000-0000-0000000000e2', '초안', '(;SZ[9];B[cc])', false);
insert into public.report_drafts (report_id, title, player_black, player_white, result, content, updated_at) values
  ('00000000-0000-0000-0000-0000000000e1', '고친 제목', '', '', '', '{"scenes": [], "summary": "새 총평", "studyPlan": ""}',
   '2026-12-28 00:00:00.123456+00');

-- 호출자를 authenticated 역할의 해당 사용자로 바꾼다. 되돌릴 때는 reset role
create function pg_temp.login(p_user uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end; $$;

-- 이 파일이 넣은 두 행만 본다 — 개발 DB 에 있던 리포트가 섞이지 않게
prepare visible as
  select title from public.reports where id in
    ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000e2') order by title;

-- ─────────────────────────────────────────────
-- 1. 로그인하지 않은 방문자
-- ─────────────────────────────────────────────
set local role anon;
select results_eq('visible', array['공개'], '방문자는 공개한 리포트만 본다');
select throws_ok($$insert into public.reports (title, sgf) values ('x', 'x')$$, '42501', null, '방문자는 만들 수 없다');
select throws_ok($$select 1 from public.report_drafts$$, '42501', null, '방문자는 임시저장을 읽을 수 없다');
select throws_ok(
  $$select public.publish_report('00000000-0000-0000-0000-0000000000e2')$$, '42501', null, '방문자는 게시할 수 없다'
);
reset role;

-- ─────────────────────────────────────────────
-- 2. 일반 회원
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000d2');
select results_eq('visible', array['공개'], '일반 회원도 공개한 리포트만 본다');
select throws_ok($$insert into public.reports (title, sgf) values ('x', 'x')$$, '42501', null, '일반 회원은 만들 수 없다');
select is_empty($$update public.reports set title = 'x' returning 1$$, '일반 회원은 고칠 수 없다');
select is_empty($$delete from public.reports returning 1$$, '일반 회원은 지울 수 없다');
select is_empty($$select 1 from public.report_drafts$$, '일반 회원에게는 임시저장이 보이지 않는다');
select is(
  public.publish_report('00000000-0000-0000-0000-0000000000e2'), false, '일반 회원은 게시할 수 없다'
);
reset role;

-- ─────────────────────────────────────────────
-- 3. 관리자
-- ─────────────────────────────────────────────
select pg_temp.login('00000000-0000-0000-0000-0000000000d1');
select results_eq('visible', array['공개', '초안'], '관리자는 초안도 본다');
select lives_ok($$insert into public.reports (title, sgf) values ('새 리포트', '(;SZ[9];B[cc])')$$, '관리자는 만들 수 있다');

-- 임시저장은 게시해야 공개본이 된다
select results_eq('visible', array['공개', '초안'], '임시저장만으로는 공개본이 바뀌지 않는다');
select is(
  public.publish_report('00000000-0000-0000-0000-0000000000e1', '2026-12-27 00:00:00+00'),
  false, '그 사이 바뀐 임시저장은 게시하지 않는다'
);
select is(
  public.publish_report('00000000-0000-0000-0000-0000000000e1'),
  false, '임시저장이 있는데 없다고 알고 게시하면 막는다'
);
select results_eq('visible', array['공개', '초안'], '게시가 막히면 공개본은 그대로다');
select is(
  public.publish_report('00000000-0000-0000-0000-0000000000e1', '2026-12-28 00:00:00.123456+00'),
  true, '지금의 임시저장을 게시한다'
);
select is(
  (select title || '/' || (content->>'summary') from public.reports where id = '00000000-0000-0000-0000-0000000000e1'),
  '고친 제목/새 총평', '게시하면 공개본이 임시저장의 내용이 된다'
);
select is(
  public.publish_report('00000000-0000-0000-0000-0000000000e2'), true, '고친 적 없는 리포트는 그대로 공개된다'
);

select isnt_empty(
  $$delete from public.reports where id = '00000000-0000-0000-0000-0000000000e2' returning 1$$,
  '관리자는 지울 수 있다'
);
reset role;

select * from finish();
rollback;
