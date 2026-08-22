-- 방 관련 RPC 는 전부 로그인 사용자 전용이다.
-- 함수 안에서도 auth.uid() / 방장 여부를 검사하지만, anon 에게는 호출 자체를 열어둘 이유가 없다.
revoke execute on function public.create_room(text, int)                from anon;
revoke execute on function public.join_room_by_invite(text)             from anon;
revoke execute on function public.rotate_room_invite(uuid)              from anon;
revoke execute on function public.transfer_room_ownership(uuid, uuid)   from anon;

-- 토픽 문자열 생성기 — 클라이언트가 REST 로 부를 이유가 없다
revoke execute on function public.room_topic(uuid) from public, anon, authenticated;
