-- ─────────────────────────────────────────────────────────────
-- consult_requests : 홈에서 받은 무료 상담 신청
--
--   방문자는 넣기만 하고, 읽고 지우는 것은 관리자만 한다.
--   개인정보 처리방침에 6개월 동안 보관한다고 알린다. 자동으로 지우는 작업은 아직 없다.
-- ─────────────────────────────────────────────────────────────

create table public.consult_requests (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (btrim(name) <> '' and char_length(name) <= 50),
  -- 숫자만 (예: 01012345678). 전화로 연락하므로 유선 번호도 받는다
  phone          text not null check (phone ~ '^(010[0-9]{8}|01[16789][0-9]{7,8}|0[2-8][0-9]{7,9})$'),
  -- 아래는 선택 항목. 적지 않으면 빈 문자열
  lesson         text not null default '' check (char_length(lesson) <= 50),
  rank           text not null default '' check (char_length(rank) <= 100),
  available_time text not null default '' check (char_length(available_time) <= 200),
  wish           text not null default '' check (char_length(wish) <= 1000),
  -- 신청하고 개인정보 수집에 동의한 시각
  created_at     timestamptz not null default now()
);

create index consult_requests_created_at_idx on public.consult_requests (created_at desc);

alter table public.consult_requests enable row level security;

create policy "상담 신청" on public.consult_requests
  for insert to anon, authenticated
  with check (true);

create policy "관리자 상담 신청 조회" on public.consult_requests
  for select to authenticated
  using ((select private.has_role('admin')));

create policy "관리자 상담 신청 삭제" on public.consult_requests
  for delete to authenticated
  using ((select private.has_role('admin')));

revoke all on public.consult_requests from anon, authenticated;
grant insert (name, phone, lesson, rank, available_time, wish) on public.consult_requests to anon, authenticated;
grant select, delete on public.consult_requests to authenticated;
