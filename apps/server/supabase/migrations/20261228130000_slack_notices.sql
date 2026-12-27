-- ─────────────────────────────────────────────────────────────
-- 신청 알림을 DB 가 Slack 으로 보낸다
--
--   웹은 서버 없이 정적 파일로 배포하므로 비밀값(웹훅 주소)을 둘 곳이 DB 의 Vault 뿐이다.
--   신청이 저장되면 트리거가 알린다. 저장하지 못한 것은 브라우저가 report_save_failure 로 알린다.
--   무엇을 어디로 보내는지는 apps/web/src/shared/lib/slack/README.md 에 있다.
-- ─────────────────────────────────────────────────────────────

-- Slack 이 링크나 전체 호출(<!channel>)로 읽는 글자를 막는다. 방문자가 적은 값은 모두 거친다
create function private.escape_slack(p_text text)
returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(p_text, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
$$;

-- 요청을 보낸 화면의 출처(예: https://hansu.app). 브라우저가 보낸 것이 아니면 null
create function private.request_origin()
returns text language plpgsql stable set search_path = '' as $$
begin
  return nullif(current_setting('request.headers', true), '')::json->>'origin';
exception when others then
  return null;
end;
$$;

-- 운영 배포가 열리는 주소인가. apps/web/src/features/analytics/env.ts 의 PRODUCTION_HOST 와 함께 고친다
create function private.is_production_origin(p_origin text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_origin ~ '^https://((www\.)?hansu\.app|baduk-coach-web\.vercel\.app)$', false);
$$;

-- 손님이 아니라 우리가 한 요청인가. 관리자로 로그인했거나 운영이 아닌 주소에서 왔으면 그렇다.
-- 출처를 모르면 손님으로 본다 — 우리 알림이 섞이는 것보다 손님의 신청을 놓치는 것이 나쁘다
create function private.is_internal_request()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_role('admin')
      or (private.request_origin() is not null and not private.is_production_origin(private.request_origin()));
$$;

-- 손님의 행동을 Slack 으로 알린다. 거르는 일은 여기서만 한다.
-- 신청은 이미 저장됐으므로 알림이 실패해도 던지지 않는다 — 던지면 신청까지 취소된다
create function private.notify_slack(p_webhook text, p_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
begin
  if private.is_internal_request() then return; end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = p_webhook;
  if v_url is null then return; end if;

  perform net.http_post(url := v_url, body := jsonb_build_object('text', p_text));
exception when others then
  -- 웹훅 주소가 섞일 수 있는 오류 메시지는 남기지 않는다
  raise warning 'Slack 알림을 보내지 못했습니다 (%): %', p_webhook, sqlstate;
end;
$$;

-- 알림에 붙이는 관리 화면 링크
create function private.admin_link(p_path text, p_label text)
returns text language sql stable set search_path = '' as $$
  select '<' || case when private.is_production_origin(private.request_origin())
                     then private.request_origin() else 'https://hansu.app' end
             || p_path || '|' || p_label || '>';
$$;

-- 이름과 전화번호는 보내지 않는다 — 관리 화면에서만 본다
create function private.notify_consult_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_slack('request_slack_webhook', concat_ws(E'\n',
    '새 무료 상담 신청이 들어왔어요.',
    '',
    '• 관심 있는 수업: ' || coalesce(nullif(private.escape_slack(new.lesson), ''), '아직 정하지 않았어요'),
    '• 지금 기력: ' || coalesce(nullif(private.escape_slack(new.rank), ''), '-'),
    '• 수업 가능한 시간: ' || coalesce(nullif(private.escape_slack(new.available_time), ''), '-'),
    '• 배우고 싶은 것: ' || coalesce(nullif(private.escape_slack(new.wish), ''), '-'),
    '',
    private.admin_link('/admin/consults', '신청 내역 보기')
  ));
  return null;
end;
$$;

create trigger consult_requests_notify
  after insert on public.consult_requests
  for each row execute function private.notify_consult_request();

-- 사유에는 건강 같은 사정이 적힐 수 있어, 적었는지만 알리고 내용은 관리 화면에서 본다
create function private.notify_lesson_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_slack('request_slack_webhook', concat_ws(E'\n',
    '새 수업 변경·취소·환불 요청이 들어왔어요.',
    '',
    '• 요청 종류: ' || case new.kind when 'change' then '일정 변경' when 'cancel' then '수업 취소' when 'refund' then '환불' end,
    '• 어떤 수업: ' || private.escape_slack(new.lesson),
    '• 희망 일시나 사유: ' || case when new.detail = '' then '-' else '적었어요 (관리 화면에서 확인)' end,
    '',
    private.admin_link('/admin/lesson-requests', '요청 내역 보기')
  ));
  return null;
end;
$$;

create trigger lesson_requests_notify
  after insert on public.lesson_requests
  for each row execute function private.notify_lesson_request();

-- 번호와 기보는 보내지 않는다
create function private.notify_report_launch_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_internal then
    perform private.notify_slack('event_log_slack_webhook',
      E'기보 리포트 출시 알림 신청이 들어왔어요.\n\n• 고른 상품: '
        || case new.plan_id when 'report-trial' then '체험 ' else '' end || new.reports || '판');
  end if;
  return null;
end;
$$;

create trigger report_launch_alerts_notify
  after insert on private.report_launch_alerts
  for each row execute function private.notify_report_launch_alert();

-- 우리가 한 신청인지는 이제 DB 도 판정한다. 부르는 쪽은 p_is_internal 을 넘기지 않아도 된다
create or replace function public.request_report_launch_alert(
  p_phone text, p_plan_id text, p_reports int, p_sgf text, p_is_internal boolean default false
)
returns void language sql security definer set search_path = '' as $$
  -- 기보 없이 부르면 빈 문자열이 되어 CHECK 가 막는다
  insert into private.report_launch_alerts (phone, plan_id, reports, sgf, is_internal)
  values (p_phone, p_plan_id, p_reports, coalesce(p_sgf, ''), coalesce(p_is_internal, false) or private.is_internal_request());
$$;

-- 저장 실패를 알린 시각. 누구나 부를 수 있는 함수라 채널이 넘치지 않게 센다
create table private.save_failure_notices (
  notified_at timestamptz not null default now()
);

revoke all on private.save_failure_notices from public, anon, authenticated;

-- 방문자가 보낸 것을 저장하지 못했다고 브라우저가 알린다. 한 시간에 10번까지만 보낸다.
-- 적은 내용이 섞이지 않게 종류와 오류 코드만 받고, 코드 모양이 아니면 버린다
create function public.report_save_failure(p_kind text, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_label text := case p_kind
    when 'consult' then '상담 신청'
    when 'lesson_request' then '수업 요청'
    when 'launch_alert' then '출시 알림 신청'
  end;
begin
  if v_label is null or private.is_internal_request() then return; end if;

  delete from private.save_failure_notices where notified_at < now() - interval '1 hour';
  if (select count(*) from private.save_failure_notices) >= 10 then return; end if;
  insert into private.save_failure_notices default values;

  perform private.notify_slack('error_log_slack_webhook',
    v_label || E'을 저장하지 못했어요. 손님은 다시 시도해 달라는 안내를 봤어요.\n\n• 오류 코드: '
      || case when p_code ~ '^[A-Za-z0-9]{1,10}$' then p_code else '코드 없음' end);
end;
$$;

revoke execute on function public.report_save_failure(text, text) from public;
grant  execute on function public.report_save_failure(text, text) to anon, authenticated;

revoke execute on function private.escape_slack(text) from public, anon, authenticated;
revoke execute on function private.request_origin() from public, anon, authenticated;
revoke execute on function private.is_production_origin(text) from public, anon, authenticated;
revoke execute on function private.is_internal_request() from public, anon, authenticated;
revoke execute on function private.notify_slack(text, text) from public, anon, authenticated;
revoke execute on function private.admin_link(text, text) from public, anon, authenticated;
revoke execute on function private.notify_consult_request() from public, anon, authenticated;
revoke execute on function private.notify_lesson_request() from public, anon, authenticated;
revoke execute on function private.notify_report_launch_alert() from public, anon, authenticated;
