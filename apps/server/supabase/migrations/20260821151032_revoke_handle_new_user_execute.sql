-- 트리거 전용 함수 — REST(rpc)로 호출될 이유가 없다
revoke execute on function public.handle_new_user() from public, anon, authenticated;
