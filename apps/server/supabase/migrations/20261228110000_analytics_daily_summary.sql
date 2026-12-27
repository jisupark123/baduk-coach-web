-- ─────────────────────────────────────────────────────────────
-- 방문 기록의 하루 요약을 매일 아침 Slack 으로 보낸다
--
--   웹을 거치지 않고 DB 에서 바로 보낸다 — 통계를 읽는 API 나 열쇠를 웹에 두지 않아도 된다.
--   웹훅 주소는 Vault 의 event_log_slack_webhook 에 둔다. 없으면 보내지 않는다 (로컬이 그렇다).
-- ─────────────────────────────────────────────────────────────

create extension if not exists pg_net with schema extensions;

-- 하루(한국 시간)의 요약 본문. 운영에서 온 손님의 기록만 센다
create function private.analytics_daily_summary(p_day date)
returns text language sql stable security definer set search_path = '' as $$
  with bounds as (
    select p_day::timestamp at time zone 'Asia/Seoul' as since,
           (p_day + 1)::timestamp at time zone 'Asia/Seoul' as until
  ),
  events as (
    select e.visit_id, e.kind, e.props
    from private.analytics_events e, bounds b
    where e.received_at >= b.since and e.received_at < b.until
      and e.app_env = 'production' and not e.is_internal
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
                              where a.agreed_at >= b.since and a.agreed_at < b.until),
    '• 수업 변경·취소·환불 요청: ' || s.requests,
    case when s.failed > 0 then '• 신청·요청 저장 실패: ' || s.failed end
  )
  from steps s, source_line l;
$$;

create function private.send_analytics_daily_summary()
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'event_log_slack_webhook';
  if v_url is null then return; end if;

  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('text',
      private.analytics_daily_summary((now() at time zone 'Asia/Seoul')::date - 1))
  );
end;
$$;

revoke execute on function private.analytics_daily_summary(date) from public, anon, authenticated;
revoke execute on function private.send_analytics_daily_summary() from public, anon, authenticated;

select cron.schedule(
  'send-analytics-daily-summary',
  '0 0 * * *',  -- 00:00 UTC = 09:00 KST
  $$select private.send_analytics_daily_summary()$$
);
