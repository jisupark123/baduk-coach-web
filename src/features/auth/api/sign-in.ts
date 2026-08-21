'use client';

import { getSupabase } from '@/shared/lib/supabase/client';

export type OauthProvider = 'google';

/**
 * 소셜 로그인 시작. 로그인 후 `next` 경로로 돌아온다.
 * (카카오는 provider 설정 후 OauthProvider에 추가)
 */
export async function signInWith(provider: OauthProvider, next: string = '/') {
  const supabase = getSupabase();

  return supabase.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
}
