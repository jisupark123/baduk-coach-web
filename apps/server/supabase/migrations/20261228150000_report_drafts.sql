-- ─────────────────────────────────────────────────────────────
-- report_drafts : 리포트의 임시저장
--
--   편집 화면은 여기에만 쓰고, 게시할 때 public.reports 로 옮긴다. 그래서 공개 중인 리포트를 고쳐도 게시하기 전에는
--   방문자에게 보이지 않는다. reports 에 컬럼으로 두지 않는 것은 공개한 행을 방문자가 통째로 읽을 수 있기 때문이다.
--   행이 없으면 아직 고친 적이 없는 리포트이고, reports 의 내용이 편집의 시작점이다.
--   게시한 뒤에도 행을 남긴다 — updated_at 으로 다른 탭이 먼저 저장했는지 가린다.
-- ─────────────────────────────────────────────────────────────
create table public.report_drafts (
  report_id    uuid primary key references public.reports(id) on delete cascade,
  -- 쓰는 중에는 제목이 비어 있을 수 있다. 게시할 때는 reports 의 제약이 막는다
  title        text not null check (char_length(title) <= 100),
  player_black text not null check (char_length(player_black) <= 50),
  player_white text not null check (char_length(player_white) <= 50),
  result       text not null check (char_length(result) <= 50),
  content      jsonb not null check (jsonb_typeof(content) = 'object' and octet_length(content::text) <= 500000),
  updated_at   timestamptz not null default now()
);

alter table public.report_drafts enable row level security;

create policy "관리자 임시저장 관리" on public.report_drafts
  for all to authenticated
  using ((select private.has_role('admin')))
  with check ((select private.has_role('admin')));

revoke all on public.report_drafts from anon, authenticated;
grant select, insert, update on public.report_drafts to authenticated;

-- 임시저장을 공개본으로 옮기고 공개한다. 권한은 두 테이블의 RLS 가 판정한다.
-- p_draft_updated_at 은 게시하려는 임시저장의 시각이다(임시저장이 없으면 null). 그 사이 다른 곳에서 저장했으면
-- 아무것도 바꾸지 않고 false 를 돌려준다 — 확인하지 않은 내용이 공개되지 않게.
create function public.publish_report(p_report_id uuid, p_draft_updated_at timestamptz default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_draft_updated_at is null then
    update public.reports r
       set is_published = true
     where r.id = p_report_id
       and not exists (select 1 from public.report_drafts d where d.report_id = r.id);
  else
    update public.reports r
       set title        = d.title,
           player_black = d.player_black,
           player_white = d.player_white,
           result       = d.result,
           content      = d.content,
           is_published = true,
           updated_at   = now()
      from public.report_drafts d
     where r.id = p_report_id and d.report_id = r.id and d.updated_at = p_draft_updated_at;
  end if;

  return found;
end; $$;

revoke execute on function public.publish_report(uuid, timestamptz) from public, anon;
grant execute on function public.publish_report(uuid, timestamptz) to authenticated;
