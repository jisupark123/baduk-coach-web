-- ─────────────────────────────────────────────────────────────
-- report_demand_events : 기보 리포트 신청 창의 단계별 기록 (수요 확인용)
--
--   기보 리포트는 아직 팔지 않는다. 홈의 신청 창에서 어디까지 가는지만 센다.
--   누구인지 알 수 있는 값(이름 · 연락처 · 기보 · 파일명 · user_id)은 담지 않는다.
--   visit_id 는 페이지를 열 때마다 새로 만드는 임의의 값이라 같은 사람의 재방문을 잇지 못한다.
--   방문자는 넣기만 한다. 읽는 것은 SQL 로만 한다.
-- ─────────────────────────────────────────────────────────────

create table public.report_demand_events (
  id         bigint generated always as identity primary key,
  visit_id   uuid not null,
  plan_id    text not null check (plan_id in ('report-trial', 'report')),
  reports    int  not null check (reports in (1, 4, 8)),
  step       text not null check (step in ('open', 'file_invalid', 'file', 'submit')),
  created_at timestamptz not null default now(),
  -- 한 방문에서 같은 단계를 여러 번 거쳐도 한 번만 센다
  unique (visit_id, plan_id, reports, step)
);

alter table public.report_demand_events enable row level security;

create policy "신청 단계 기록" on public.report_demand_events
  for insert to anon, authenticated
  with check (true);

revoke all on public.report_demand_events from anon, authenticated;
grant insert (visit_id, plan_id, reports, step) on public.report_demand_events to anon, authenticated;
