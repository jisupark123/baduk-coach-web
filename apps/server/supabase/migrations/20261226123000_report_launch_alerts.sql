-- ─────────────────────────────────────────────────────────────
-- report_launch_alerts : 기보 리포트 출시 안내를 받을 전화번호
--
--   홈의 신청 창에서 동의한 사람만 남긴다. 출시 안내 문자에만 쓴다.
--   수요 기록(report_demand_events)의 visit_id 는 담지 않는다 — 익명 기록이 전화번호와 이어지면 안 된다.
--   private 스키마에 두어 API 로는 읽지 못한다. 남기는 것만 함수로 열고, 읽는 것은 SQL 로만 한다.
--   안내를 보낸 뒤 바로 지운다. 보내지 못해도 6개월이 지나면 cron 이 지운다.
-- ─────────────────────────────────────────────────────────────

create table private.report_launch_alerts (
  -- 숫자만 (예: 01012345678)
  phone     text primary key check (phone ~ '^01[016789][0-9]{7,8}$'),
  plan_id   text not null check (plan_id in ('report-trial', 'report')),
  reports   int  not null check (reports in (1, 4, 8)),
  agreed_at timestamptz not null default now()
);

create index report_launch_alerts_agreed_at_idx on private.report_launch_alerts (agreed_at);

alter table private.report_launch_alerts enable row level security;
revoke all on private.report_launch_alerts from public, anon, authenticated;

-- 이미 남긴 번호면 고른 상품과 동의 시각만 새로 고친다.
-- 새 번호인지 돌려주지 않는다 — 남의 번호가 등록돼 있는지 알아낼 수 있으면 안 된다.
create function public.request_report_launch_alert(p_phone text, p_plan_id text, p_reports int)
returns void language sql security definer set search_path = '' as $$
  insert into private.report_launch_alerts (phone, plan_id, reports)
  values (p_phone, p_plan_id, p_reports)
  on conflict (phone) do update
    set plan_id = excluded.plan_id, reports = excluded.reports, agreed_at = now();
$$;

revoke execute on function public.request_report_launch_alert(text, text, int) from public;
grant  execute on function public.request_report_launch_alert(text, text, int) to anon, authenticated;

create function private.purge_report_launch_alerts()
returns void language sql security definer set search_path = '' as $$
  -- 매일 한 번 돌므로 하루 일찍 지워야 6개월을 넘기지 않는다
  delete from private.report_launch_alerts where agreed_at < now() - interval '6 months' + interval '1 day';
$$;

revoke execute on function private.purge_report_launch_alerts() from public, anon, authenticated;

select cron.schedule(
  'purge-report-launch-alerts',
  '30 19 * * *',  -- 19:30 UTC = 04:30 KST
  $$select private.purge_report_launch_alerts()$$
);
