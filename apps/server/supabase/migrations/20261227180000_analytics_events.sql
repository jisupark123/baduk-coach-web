-- ─────────────────────────────────────────────────────────────
-- analytics_events : 방문자의 행동 기록 (웹 src/features/analytics)
--
--   누구인지 알 수 있는 값(이름 · 연락처 · user_id · 방 ID · 초대 토큰)은 담지 않는다.
--   visit_id 는 브라우저 탭을 열 때마다 새로 만드는 임의의 값이라 같은 사람의 재방문을 잇지 못한다.
--   kind 와 props 의 뜻은 웹의 타입(analytics.type.ts)이 정한다. 여기서는 모양과 크기만 막는다.
--   private 스키마에 두어 API 로는 읽지 못한다. 남기는 것만 함수로 열고, 읽는 것은 SQL 로만 한다.
-- ─────────────────────────────────────────────────────────────

create table private.analytics_events (
  -- 브라우저가 만든다. 같은 기록을 다시 보내도 한 번만 남게 하는 키
  id          uuid primary key,
  visit_id    uuid not null,
  kind        text not null check (kind ~ '^[a-z][a-z_]{1,39}$'),
  -- 화면의 주소 모양 (예: /rooms/[id]). 실제 ID 와 토큰은 담지 않는다
  path        text not null check (char_length(path) <= 100),
  props       jsonb not null check (jsonb_typeof(props) = 'object' and octet_length(props::text) <= 2048),
  -- 브라우저의 시계로 잰 시각. 기기 시계가 틀리면 어긋나므로 기간은 received_at 으로 자른다
  client_at   timestamptz not null,
  app_env     text not null check (app_env in ('development', 'preview', 'production')),
  device      text not null check (device in ('mobile', 'desktop')),
  -- 관리 화면에 들어온 적이 있는 브라우저인가. 집계에서 운영자를 뺄 때 쓴다
  is_internal boolean not null,
  received_at timestamptz not null default now()
);

create index analytics_events_received_at_idx on private.analytics_events (received_at);
create index analytics_events_visit_id_idx on private.analytics_events (visit_id);

alter table private.analytics_events enable row level security;
revoke all on private.analytics_events from public, anon, authenticated;

-- 한 건이라도 모양이 틀리면 묶음 전체를 거절한다. 이미 받은 id 는 조용히 건너뛴다.
create function public.record_analytics_events(p_events jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_events) > 50 then
    raise exception 'invalid_events' using errcode = '22023';
  end if;

  insert into private.analytics_events
    (id, visit_id, kind, path, props, client_at, app_env, device, is_internal)
  select e.id, e.visit_id, e.kind, e.path, e.props, e.client_at, e.app_env, e.device, e.is_internal
  from jsonb_to_recordset(p_events) as e (
    id uuid, visit_id uuid, kind text, path text, props jsonb,
    client_at timestamptz, app_env text, device text, is_internal boolean
  )
  on conflict (id) do nothing;
end;
$$;

revoke execute on function public.record_analytics_events(jsonb) from public;
grant  execute on function public.record_analytics_events(jsonb) to anon, authenticated;

create function private.purge_analytics_events()
returns void language sql security definer set search_path = '' as $$
  -- 매일 한 번 돌므로 하루 일찍 지워야 1년을 넘기지 않는다
  delete from private.analytics_events where received_at < now() - interval '1 year' + interval '1 day';
$$;

revoke execute on function private.purge_analytics_events() from public, anon, authenticated;

select cron.schedule(
  'purge-analytics-events',
  '40 19 * * *',  -- 19:40 UTC = 04:40 KST
  $$select private.purge_analytics_events()$$
);
