-- ─────────────────────────────────────────────────────────────
-- 출시 알림 신청에 올린 기보를 함께 저장하고, 신청마다 한 줄씩 남긴다
--
--   같은 번호로 다시 신청해도 앞의 신청과 기보를 덮어쓰지 않는다. 문자를 보낼 때 번호의 중복을 없앤다.
--   읽지 못하는 것과 6개월 뒤에 지우는 것은 그대로다. 기보도 같은 줄에 있어 함께 지워진다.
-- ─────────────────────────────────────────────────────────────

alter table private.report_launch_alerts drop constraint report_launch_alerts_pkey;
alter table private.report_launch_alerts
  add column id  uuid primary key default gen_random_uuid(),
  -- SGF 원문. 이 열이 생기기 전의 신청만 비어 있다. 상한은 room_upload_requests 와 같은 1MB
  add column sgf text check (octet_length(sgf) between 1 and 1048576);

-- 지워 달라는 번호를 찾을 때 쓴다
create index report_launch_alerts_phone_idx on private.report_launch_alerts (phone);

drop function public.request_report_launch_alert(text, text, int);

create function public.request_report_launch_alert(p_phone text, p_plan_id text, p_reports int, p_sgf text)
returns void language sql security definer set search_path = '' as $$
  -- 기보 없이 부르면 빈 문자열이 되어 CHECK 가 막는다
  insert into private.report_launch_alerts (phone, plan_id, reports, sgf)
  values (p_phone, p_plan_id, p_reports, coalesce(p_sgf, ''));
$$;

revoke execute on function public.request_report_launch_alert(text, text, int, text) from public;
grant  execute on function public.request_report_launch_alert(text, text, int, text) to anon, authenticated;
