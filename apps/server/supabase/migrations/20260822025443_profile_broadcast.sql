-- ─────────────────────────────────────────────────────────────
-- 표시 이름 변경을 방에 전파
--   게스트는 자동 배정받은 '게스트 N' 을 방 안에서 바꿀 수 있다.
--   room_members 는 그대로라 members 트리거가 돌지 않으므로 profiles 에서 직접 쏜다.
-- ─────────────────────────────────────────────────────────────
create or replace function public.notify_profile_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'members', public.room_topic(m.room_id), true)
    from public.room_members m
   where m.user_id = new.id;

  return null;
end; $$;

create trigger profiles_broadcast after update on public.profiles
  for each row
  when (old.nickname is distinct from new.nickname or old.avatar_url is distinct from new.avatar_url)
  execute function public.notify_profile_change();

revoke execute on function public.notify_profile_change() from public, anon, authenticated;
