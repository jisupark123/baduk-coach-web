import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 지금 로그인한 사용자. 비로그인이면 null. 세션이 아직 유효한지 Supabase Auth 에 물어본다.
 * 연결이 안 돼 확인하지 못한 것은 비로그인과 다르므로 던진다 — 로그인한 사람을 로그인 화면으로 보내지 않는다.
 */
export async function getCurrentUser() {
  const {
    data: { user },
    error,
  } = await getSupabase().auth.getUser();

  if (error && isAuthRetryableFetchError(error)) throw error;

  return user;
}

/** 브라우저에 저장된 세션의 사용자 ID. 요청을 보내지 않는다. 쓰기와 폴링처럼 권한을 DB 가 다시 판정하는 곳에 쓴다 */
export async function getSessionUserId() {
  const { data } = await getSupabase().auth.getSession();

  return data.session?.user.id ?? null;
}
