'use client';

import { useEffect, useRef, useState } from 'react';

import { signInAsQa } from '@/features/auth/api/qa-sign-in';
import { qaAccount } from '@/features/auth/qa-login';
import { safeNextPath } from '@/features/auth/safe-next';

export function QaLogin() {
  const [error, setError] = useState<string | null>(null);
  // StrictMode 가 효과를 두 번 돌려도 로그인은 한 번만 한다 (로컬 GoTrue 의 로그인 리밋, docs/QA.md §5)
  const isStartedRef = useRef(false);

  useEffect(() => {
    if (isStartedRef.current) return;

    isStartedRef.current = true;

    const params = new URLSearchParams(window.location.search);

    const login = async () => {
      const account = qaAccount(params.get('as'));

      if (!account) return 'as 는 소문자·숫자·하이픈 1~32자여야 합니다.';

      return signInAsQa(account);
    };

    void login().then((failure) => {
      if (failure) setError(failure);
      else window.location.replace(safeNextPath(params.get('next')));
    });
  }, []);

  return (
    <div className='flex min-h-svh items-center justify-center bg-background p-4 text-foreground'>
      {error ? <p data-testid='qa-login-error'>{error}</p> : <p>QA 계정으로 로그인하는 중…</p>}
    </div>
  );
}
