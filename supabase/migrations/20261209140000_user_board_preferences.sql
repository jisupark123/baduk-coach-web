-- ─────────────────────────────────────────────────────────────
-- user_board_preferences : 반상 표시 설정 (유저별)
--
--   수순 표시 · 사용자 구분 표시는 내 화면에만 적용되는 보기 옵션이다. 방이 아니라 사람에 붙으므로
--   어느 방에 들어가도 같은 설정으로 보인다.
--
--   profiles 에 컬럼으로 두지 않는 이유 — profiles UPDATE 에는 profiles_broadcast 트리거가 걸려 있어,
--   스위치를 누를 때마다 내가 속한 모든 방에 'members' 이벤트가 퍼진다.
--
--   행이 없으면 기본값(아래 default)으로 본다. 처음 바꿀 때 upsert 로 행이 생긴다.
-- ─────────────────────────────────────────────────────────────
create table public.user_board_preferences (
  user_id                    uuid primary key references auth.users(id) on delete cascade,
  -- 원본 기보에서 돌 위 수순 번호. 원본은 마지막 수 표식으로 충분해 기본은 꺼 둔다
  main_sequence_numbers      boolean not null default false,
  -- 놓아보기에서 돌 위 수순 번호. 기본은 꺼 둔다
  variation_sequence_numbers boolean not null default false,
  -- 놓아보기에서 돌 테두리를 둔 사람 색으로 칠한다
  variation_actor_colors     boolean not null default true,
  updated_at                 timestamptz not null default now()
);

alter table public.user_board_preferences enable row level security;

create policy "본인 표시 설정 조회" on public.user_board_preferences
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "본인 표시 설정 생성" on public.user_board_preferences
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "본인 표시 설정 수정" on public.user_board_preferences
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.user_board_preferences to authenticated;
