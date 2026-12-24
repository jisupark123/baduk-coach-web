-- ─────────────────────────────────────────────────────────────
-- reports : 사범님이 쓴 기보 리포트
--
--   지금은 홈에 보여 주는 견본만 다룬다. 받는 사람(학생)은 없고, 공개한 리포트는 누구나 읽는다.
--   본문(content)은 { scenes, summary, studyPlan } 이다. 모양의 정본은 웹의 src/features/reports/content.ts.
--   기보(sgf)는 수순 · 초기 배치만 남긴 SGF 다. 원본 파일의 주석과 대국자 정보는 넣지 않는다 (공개되므로).
-- ─────────────────────────────────────────────────────────────

-- 리포트를 만들고 고칠 수 있는 사람. API 로는 보거나 바꿀 수 없고 SQL 로만 넣는다
create table private.report_editors (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 지금 로그인한 사람이 리포트 작성자인가. RLS 와 웹(관리 화면 진입)이 함께 쓴다
create function public.is_report_editor()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.report_editors where user_id = (select auth.uid()));
$$;

revoke execute on function public.is_report_editor() from public, anon;
grant execute on function public.is_report_editor() to authenticated;

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(title) between 1 and 100),
  player_black text not null default '' check (char_length(player_black) <= 50),
  player_white text not null default '' check (char_length(player_white) <= 50),
  result       text not null default '' check (char_length(result) <= 50),
  sgf          text not null check (octet_length(sgf) between 1 and 100000),
  content      jsonb not null default '{"scenes": [], "summary": "", "studyPlan": ""}'::jsonb
               check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 500000),
  is_published boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.reports enable row level security;

-- 견본은 로그인하지 않은 방문자(anon)도 읽는다
create policy "공개한 리포트 조회" on public.reports
  for select to anon, authenticated
  using (is_published);

create policy "작성자 리포트 관리" on public.reports
  for all to authenticated
  using ((select public.is_report_editor()))
  with check ((select public.is_report_editor()));

revoke all on public.reports from anon, authenticated;
grant select on public.reports to anon;
grant select, insert, update, delete on public.reports to authenticated;
