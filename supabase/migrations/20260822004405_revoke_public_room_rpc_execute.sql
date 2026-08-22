-- 앞선 revoke_anon_room_rpc_execute 는 실효가 없었다.
-- 함수는 기본적으로 PUBLIC 에 EXECUTE 가 부여되고 anon 이 이를 상속하므로,
-- anon 에서만 회수해도 PUBLIC 경로로 여전히 호출된다. PUBLIC 에서 걷어내고
-- authenticated 에만 다시 부여해야 한다.
--
-- (join_room_by_invite / approve_join_request / reject_join_request 는
--  room_join_approval 에서 CREATE 되며 기본 권한이 되살아났다.)

revoke execute on function public.create_room(text, int)              from public, anon;
revoke execute on function public.join_room_by_invite(text)           from public, anon;
revoke execute on function public.approve_join_request(uuid)          from public, anon;
revoke execute on function public.reject_join_request(uuid)           from public, anon;
revoke execute on function public.transfer_room_ownership(uuid, uuid) from public, anon;

grant execute on function public.create_room(text, int)              to authenticated;
grant execute on function public.join_room_by_invite(text)           to authenticated;
grant execute on function public.approve_join_request(uuid)          to authenticated;
grant execute on function public.reject_join_request(uuid)           to authenticated;
grant execute on function public.transfer_room_ownership(uuid, uuid) to authenticated;

-- 트리거 · 헬퍼 전용 함수도 같은 이유로 PUBLIC 에서 회수한다
revoke execute on function public.room_topic(uuid)          from public, anon, authenticated;
revoke execute on function public.notify_join_request()     from public, anon, authenticated;
revoke execute on function public.notify_room_change()      from public, anon, authenticated;
revoke execute on function public.notify_member_change()    from public, anon, authenticated;
revoke execute on function public.notify_upload_request()   from public, anon, authenticated;
