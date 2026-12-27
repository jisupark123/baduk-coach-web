-- 방문 기록 (analytics_events)
--   판정: 방문자가 기록을 남길 수만 있고 읽지는 못하는가. 다시 보낸 기록은 한 번만 남는가. 기간이 지나면 지워지는가.
--   실행: pnpm test:db (트랜잭션 안에서 돌고 끝나면 롤백된다)
begin;

create extension if not exists pgtap with schema extensions;

select plan(11);

-- 기본 모양의 기록에 patch 를 덮어써 한 건짜리 묶음을 만든다
create function pg_temp.events(patch jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'id', '00000000-0000-0000-0000-0000000000e1', 'visit_id', '00000000-0000-0000-0000-0000000000f1',
    'kind', 'page_viewed', 'path', '/', 'props', '{}'::jsonb, 'client_at', '2026-12-27T00:00:00Z',
    'app_env', 'development', 'device', 'desktop', 'is_internal', false
  ) || patch);
$$;

set local role anon;
select lives_ok($$select public.record_analytics_events(pg_temp.events())$$, '방문자는 기록을 남길 수 있다');
select lives_ok($$select public.record_analytics_events(pg_temp.events())$$, '같은 기록을 다시 보내도 성공한다');
select throws_ok(
  $$select public.record_analytics_events(pg_temp.events('{"kind": "Bad Kind"}'))$$, '23514', null, '정한 모양의 종류만 받는다'
);
select throws_ok(
  $$select public.record_analytics_events(pg_temp.events(
    jsonb_build_object('id', gen_random_uuid(), 'props', jsonb_build_object('x', repeat('a', 3000)))))$$,
  '23514', null, '너무 큰 내용은 받지 않는다'
);
select throws_ok(
  $$select public.record_analytics_events((select jsonb_agg('{}'::jsonb) from generate_series(1, 51)))$$,
  '22023', null, '한 번에 50건까지만 받는다'
);
select throws_ok($$select public.record_analytics_events(null)$$, '22023', null, '빈 값은 받지 않는다');
select throws_ok($$select * from private.analytics_events$$, '42501', null, '방문자는 읽을 수 없다');
reset role;

set local role authenticated;
select throws_ok($$select * from private.analytics_events$$, '42501', null, '로그인한 회원도 읽을 수 없다');
reset role;

select results_eq(
  $$select count(*)::int from private.analytics_events where visit_id = '00000000-0000-0000-0000-0000000000f1'$$,
  array[1], '다시 보낸 기록은 한 번만 남는다'
);

select public.record_analytics_events(pg_temp.events('{"id": "00000000-0000-0000-0000-0000000000e2"}'));
update private.analytics_events set received_at = now() - interval '1 year'
where id = '00000000-0000-0000-0000-0000000000e2';
select private.purge_analytics_events();

select is_empty(
  $$select 1 from private.analytics_events where id = '00000000-0000-0000-0000-0000000000e2'$$, '1년이 되면 지운다'
);
select isnt_empty(
  $$select 1 from private.analytics_events where id = '00000000-0000-0000-0000-0000000000e1'$$, '기간이 남은 기록은 그대로 둔다'
);

select * from finish();
rollback;
