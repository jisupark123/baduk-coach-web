'use client';

import { useEffect } from 'react';

import { safeNextPath } from '@/features/auth/safe-next';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { getSupabase } from '@/shared/lib/supabase/client';
import { loginFailedPath } from '@/shared/utils/paths';

/**
 * 주소의 `code` 를 세션으로 바꾸는 일은 Supabase 클라이언트가 만들어질 때 스스로 한다(`detectSessionInUrl`).
 * 여기서 `exchangeCodeForSession` 을 또 부르면 이미 쓴 코드라 실패하므로, 끝나기를 기다려 결과만 본다.
 */
async function finishLogin(next: string) {
  const { auth } = getSupabase();
  const { error } = await auth.initialize();
  const { data } = await auth.getSession();

  // 게스트 세션만 있으면 로그인하기 전 그대로다
  const isLoggedIn = !error && data.session && !data.session.user.is_anonymous;

  return isLoggedIn ? next : loginFailedPath(next);
}

export function AuthCallback() {
  useEffect(() => {
    const next = safeNextPath(new URLSearchParams(window.location.search).get('next'));

    // 새 문서로 옮겨야 로그인 결과가 방문 기록에 남는다 (features/analytics/login.ts)
    void finishLogin(next)
      .catch(() => loginFailedPath(next))
      .then((path) => window.location.replace(path));
  }, []);

  return (
    <ScreenFrame theme='light'>
      <p role='status' className='text-stone-600'>
        로그인하는 중…
      </p>
    </ScreenFrame>
  );
}
