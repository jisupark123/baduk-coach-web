'use client';

import { getSupabase } from '@/shared/lib/supabase/client';

export type OauthProvider = 'google';

/**
 * 소셜 로그인 시작. 로그인 후 `next` 경로로 돌아온다.
 * (카카오는 provider 설정 후 OauthProvider에 추가)
 */
export async function signInWith(provider: OauthProvider, next: string = '/') {
  // 게스트 세션은 비우지 않는다. 로그인을 취소하면 게스트로 계속 있어야 한다.
  // `linkIdentity` 와 달리 익명 계정에 이어 붙이지 않고, 로그인에 성공하면 새 세션이 게스트 세션을 덮어쓴다.
  return getSupabase().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
}

/**
 * 게스트(익명) 로그인.
 * 진짜 `auth.users` 행이 생기므로 회원과 동일한 RLS · Realtime 권한 위에서 동작하고,
 * 세션이 쿠키에 남아 새로고침해도 같은 user_id — 즉 방 안에서 배정받은 색이 유지된다.
 *
 * 초대 링크에서만 부른다. 게스트는 방을 만들 수 없다 (create_room RPC 가 거부).
 */
export async function signInAsGuest() {
  const supabase = getSupabase();

  // 이미 세션이 있으면 익명 계정을 새로 파지 않는다 (회원이 게스트로 덮이는 사고 방지)
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (session) return { ok: true as const };

  const { error } = await supabase.auth.signInAnonymously();

  // 프로젝트에서 익명 로그인이 꺼져 있으면 422 `anonymous_provider_disabled` 가 온다.
  // 코드를 그대로 넘겨 호출 쪽이 "로그인으로 참여하세요" 안내를 띄울 수 있게 한다.
  if (error) return { ok: false as const, error: error.message, code: error.code };

  return { ok: true as const };
}
