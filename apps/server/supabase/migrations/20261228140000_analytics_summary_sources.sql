-- ─────────────────────────────────────────────────────────────
-- 하루 요약의 "들어온 곳"을 자세히 가른다
--
--   홍보 링크는 utm_source/utm_medium 으로 보여 광고와 일반 게시글을 가르고, 우리 사이트에서 새 탭으로 연 방문은
--   "사이트 내 이동"으로 모은다. 상담 신청까지 간 방문이 있으면 그 수를 함께 적는다.
-- ─────────────────────────────────────────────────────────────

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
  -- 들어온 곳과 상담 신청까지 갔는지를 방문마다 하나로 모은다. 전날 들어와 자정을 넘긴 방문은 들어온 곳을 몰라 빠진다.
  -- 누구나 넣을 수 있는 값이라 길이를 자르고 한 줄로 만든다
  visit_sources as (
    select visit_id,
           bool_or(kind = 'consult_submit_result' and props->>'result' = 'submitted') as consulted,
           max(regexp_replace(
             case
               -- 홍보 링크의 표시가 있으면 이전 사이트보다 먼저 쓴다
               when props->>'utm_source' is not null
                 then left(props->>'utm_source', 40) || coalesce('/' || left(props->>'utm_medium', 40), '')
               -- 우리 사이트의 링크를 새 탭으로 연 것
               when private.is_production_origin('https://' || (props->>'referrer_host')) then '사이트 내 이동'
               else coalesce(left(props->>'referrer_host', 40), '직접 방문')
             end, '[[:cntrl:]]', ' ', 'g')) filter (where kind = 'visit_started') as source
    from events
    group by visit_id
  ),
  sources as (
    select source, count(*) as visits, count(*) filter (where consulted) as consults
    from visit_sources
    where source is not null
    group by source
    order by visits desc, consults desc, source
    limit 5
  ),
  source_line as (
    select string_agg(
             private.escape_slack(source) || ' ' || visits
               || case when consults > 0 then ' (신청 ' || consults || ')' else '' end,
             ', ' order by visits desc, consults desc, source) as line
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
