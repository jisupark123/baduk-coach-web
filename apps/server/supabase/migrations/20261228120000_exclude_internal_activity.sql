-- ─────────────────────────────────────────────────────────────
-- 관리자의 행동과 시험 기록을 분석에서 뺀다
--
--   visitor_analytics_events : 분석 대상의 범위. 요약과 직접 짜는 쿼리가 모두 이 뷰를 읽어 같은 손님을 센다.
--   출시 알림은 익명 방문 기록과 이어지지 않으므로 신청한 줄에 따로 표시한다.
-- ─────────────────────────────────────────────────────────────

-- 관리자인지는 방문 도중에 밝혀지기도 하므로, 한 번이라도 표시된 방문은 앞의 기록까지 뺀다
create view private.visitor_analytics_events with (security_invoker = true) as
select e.*
from private.analytics_events e
where e.app_env = 'production'
  and not exists (
    select 1 from private.analytics_events i where i.visit_id = e.visit_id and i.is_internal
  );

revoke all on private.visitor_analytics_events from public, anon, authenticated;

-- 관리자가 했거나 운영이 아닌 곳에서 온 신청인가
alter table private.report_launch_alerts add column is_internal boolean not null default false;

drop function public.request_report_launch_alert(text, text, int, text);

create function public.request_report_launch_alert(
  p_phone text, p_plan_id text, p_reports int, p_sgf text, p_is_internal boolean
)
returns void language sql security definer set search_path = '' as $$
  -- 기보 없이 부르면 빈 문자열이 되어 CHECK 가 막는다
  insert into private.report_launch_alerts (phone, plan_id, reports, sgf, is_internal)
  values (p_phone, p_plan_id, p_reports, coalesce(p_sgf, ''), p_is_internal);
$$;

revoke execute on function public.request_report_launch_alert(text, text, int, text, boolean) from public;
grant  execute on function public.request_report_launch_alert(text, text, int, text, boolean) to anon, authenticated;

-- 하루(한국 시간)의 요약 본문. 운영에서 온 손님의 기록만 센다
create or replace function private.analytics_daily_summary(p_day date)
returns text language sql stable security definer set search_path = '' as $$
  with bounds as (
    select p_day::timestamp at time zone 'Asia/Seoul' as since,
           (p_day + 1)::timestamp at time zone 'Asia/Seoul' as until
  ),
  events as (
    select e.visit_id, e.kind, e.props
    from private.visitor_analytics_events e, bounds b
    where e.received_at >= b.since and e.received_at < b.until
  ),
  -- 단계마다 거친 방문의 수. 한 방문이 여러 번 해도 한 번으로 센다
  steps as (
    select count(distinct visit_id) filter (where kind = 'visit_started') as visits,
           count(distinct visit_id) filter (where kind = 'home_section_viewed' and props->>'section' = 'apply') as saw_form,
           count(distinct visit_id) filter (where kind = 'consult_form_started') as started,
           count(distinct visit_id) filter (where kind = 'consult_submit_result' and props->>'result' = 'submitted') as consults,
           count(distinct visit_id) filter (where kind = 'lesson_request_submit_result' and props->>'result' = 'submitted') as requests,
           count(distinct visit_id) filter (where kind = 'report_apply_opened') as report_opened,
           count(distinct visit_id) filter (where kind = 'report_apply_submitted') as report_submitted,
           count(distinct visit_id) filter (where kind in ('consult_submit_result', 'lesson_request_submit_result')
                                              and props->>'result' = 'failed') as failed
    from events
  ),
  -- 홍보 링크의 표시가 있으면 그것을, 없으면 이전 사이트의 도메인을 쓴다
  sources as (
    select coalesce(props->>'utm_source', props->>'referrer_host', '직접 방문') as source,
           count(distinct visit_id) as visits
    from events
    where kind = 'visit_started'
    group by 1
    order by 2 desc, 1
    limit 5
  ),
  -- 누구나 넣을 수 있는 값이다. Slack 이 링크나 전체 호출로 읽지 못하게 하고 한 줄로 만든다
  source_line as (
    select string_agg(
             replace(replace(replace(regexp_replace(left(source, 40), '[[:cntrl:]]', ' ', 'g'), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
             || ' ' || visits, ', ' order by visits desc, source) as line
    from sources
  )
  select concat_ws(E'\n',
    to_char(p_day, 'FMMM"월" FMDD"일"') || ' 방문 기록이에요.',
    '',
    '• 방문: ' || s.visits,
    '• 들어온 곳: ' || coalesce(l.line, '-'),
    '• 상담: 양식 봄 ' || s.saw_form || ' → 작성 시작 ' || s.started || ' → 신청 ' || s.consults,
    '• 기보 리포트: 신청 창 열기 ' || s.report_opened || ' → 신청 ' || s.report_submitted
      || ' → 출시 알림 ' || (select count(*) from private.report_launch_alerts a, bounds b
                              where a.agreed_at >= b.since and a.agreed_at < b.until
                                and not a.is_internal),
    '• 수업 변경·취소·환불 요청: ' || s.requests,
    case when s.failed > 0 then '• 신청·요청 저장 실패: ' || s.failed end
  )
  from steps s, source_line l;
$$;
