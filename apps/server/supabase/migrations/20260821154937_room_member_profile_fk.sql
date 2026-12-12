-- 멤버 목록을 조회할 때마다 아바타·닉네임이 필요하다.
-- user_id 가 auth.users 를 가리키면 PostgREST 가 profiles 를 임베드하지 못해
-- 매번 별도 쿼리로 프로필을 따로 긁어와야 한다.
-- profiles.id 자체가 auth.users(id) 를 on delete cascade 로 참조하므로,
-- 참조 대상을 profiles 로 옮겨도 사용자 삭제 시 정리되는 동작은 동일하다.

alter table public.room_members
  drop constraint room_members_user_id_fkey,
  add constraint room_members_user_id_fkey
    foreign key (user_id) references public.profiles(id) on delete cascade;

alter table public.room_upload_requests
  drop constraint room_upload_requests_requester_id_fkey,
  add constraint room_upload_requests_requester_id_fkey
    foreign key (requester_id) references public.profiles(id) on delete cascade;
