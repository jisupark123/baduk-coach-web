'use client';

import { useEffect } from 'react';

import { safeNextPath } from '@/features/auth/safe-next';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 주소의 `code` 를 세션으로 바꾸는 일은 Supabase 클라이언트가 만들어질 때 스스로 한다(`detectSessionInUrl`).
 * 여기서 `exchangeCodeForSession` 을 또 부르면 이미 쓴 코드라 실패하므로, 끝나기를 기다려 결과만 본다.
 */
async function finishLogin() {
  const next = safeNextPath(new URLSearchParams(window.location.search).get('next'));
  const { auth } = getSupabase();
  const { error } = await auth.initialize();
  const { data } = await auth.getSession();

  return !error && data.session ? next : '/login?error=auth';
}

export function AuthCallback() {
  useEffect(() => {
    // 새 문서로 옮겨야 로그인 결과가 방문 기록에 남는다 (features/analytics/login.ts)
    void finishLogin()
      .catch(() => '/login?error=auth')
      .then((path) => window.location.replace(path));
  }, []);

  return (
    <div role='status' className='flex min-h-svh items-center justify-center bg-background text-muted-foreground'>
      로그인하는 중…
    </div>
  );
}
