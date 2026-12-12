-- profiles : auth.users 의 소셜 프로필 사본 (표시 전용)
create table public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  nickname   text not null default '',
  avatar_url text,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 로그인한 사용자는 모든 프로필을 읽을 수 있다 (방 참여자 아바타 표시용)
create policy "프로필 조회" on public.profiles
  for select to authenticated
  using (true);

-- 자기 프로필만 수정
create policy "본인 프로필 수정" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 신규 가입 시 프로필 자동 생성
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nickname, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'name',            -- google
      new.raw_user_meta_data ->> 'preferred_username',
      new.raw_user_meta_data ->> 'nickname',        -- kakao
      '기사'
    ),
    coalesce(
      new.raw_user_meta_data ->> 'avatar_url',
      new.raw_user_meta_data ->> 'picture'
    )
  )
  on conflict (id) do nothing;
  return new;
end; $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
