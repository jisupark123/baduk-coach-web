-- ─────────────────────────────────────────────────────────────
-- lesson_requests : 수업 안내 페이지에서 받은 변경·취소·환불 요청
--
--   방문자는 넣기만 하고, 읽고 지우는 것은 관리자만 한다.
--   본인인지 확인하지 않고 받으므로, 이 행만 보고 수업이나 결제를 바꾸지 않는다.
--   created_at 이 "수업 24시간 전" 기준을 판정하는 시각이다. 그래서 넣는 쪽이 정할 수 없다.
-- ─────────────────────────────────────────────────────────────

create table public.lesson_requests (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('change', 'cancel', 'refund')),
  name       text not null check (btrim(name) <> '' and char_length(name) <= 50),
  -- 숫자만 (예: 01012345678). consult_requests 와 같은 모양
  phone      text not null check (phone ~ '^(010[0-9]{8}|01[16789][0-9]{7,8}|0[2-8][0-9]{7,9})$'),
  -- 어떤 수업인지 신청자가 적은 말 (예: 1월 5일 저녁 8시 수업)
  lesson     text not null check (btrim(lesson) <> '' and char_length(lesson) <= 200),
  -- 희망 일시나 사유. 적지 않으면 빈 문자열
  detail     text not null default '' check (char_length(detail) <= 1000),
  created_at timestamptz not null default now()
);

create index lesson_requests_created_at_idx on public.lesson_requests (created_at desc);

alter table public.lesson_requests enable row level security;

create policy "수업 요청 접수" on public.lesson_requests
  for insert to anon, authenticated
  with check (true);

create policy "관리자 수업 요청 조회" on public.lesson_requests
  for select to authenticated
  using ((select private.has_role('admin')));

create policy "관리자 수업 요청 삭제" on public.lesson_requests
  for delete to authenticated
  using ((select private.has_role('admin')));

revoke all on public.lesson_requests from anon, authenticated;
grant insert (kind, name, phone, lesson, detail) on public.lesson_requests to anon, authenticated;
grant select, delete on public.lesson_requests to authenticated;
