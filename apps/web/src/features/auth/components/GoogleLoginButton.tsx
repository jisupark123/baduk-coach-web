'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

import { trackLoginAttempt, trackLoginStartFailure } from '@/features/analytics/login';
import { signInWith } from '@/features/auth/api/sign-in';
import { isInAppBrowser } from '@/features/auth/in-app-browser';
import { Button } from '@/shared/components/ui/button';

function GoogleIcon() {
  return (
    <svg viewBox='0 0 24 24' aria-hidden='true' className='size-5'>
      <path
        fill='#4285F4'
        d='M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z'
      />
      <path
        fill='#34A853'
        d='M12 24c3.24 0 5.96-1.08 7.94-2.92l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.09A12 12 0 0 0 12 24Z'
      />
      <path fill='#FBBC05' d='M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.26a12 12 0 0 0 0 10.74l4.01-3.09Z' />
      <path
        fill='#EA4335'
        d='M12 4.77c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.18 15.24 0 12 0A12 12 0 0 0 1.26 6.63l4.01 3.09C6.22 6.88 8.87 4.77 12 4.77Z'
      />
    </svg>
  );
}

/** 브라우저 종류는 바뀌지 않으므로 구독할 것이 없다 */
const subscribeNothing = () => () => {};

export function GoogleLoginButton({ next = '/' }: { next?: string }) {
  const [loading, setLoading] = useState(false);
  const [isFailed, setFailed] = useState(false);
  // 정적 HTML 에는 브라우저 정보가 없으므로 화면이 뜬 뒤에 본다
  const isInApp = useSyncExternalStore(
    subscribeNothing,
    () => isInAppBrowser(navigator.userAgent),
    () => false,
  );

  useEffect(() => {
    // 구글에서 뒤로 돌아오면 브라우저가 '연결 중' 이던 화면을 그대로 되살릴 수 있다
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false);
    };

    window.addEventListener('pageshow', handlePageShow);

    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  const handleClick = async () => {
    setLoading(true);
    setFailed(false);
    trackLoginAttempt();

    const { error } = await signInWith('google', next).catch((reason: unknown) => ({ error: reason }));

    // 성공 시에는 구글로 리다이렉트되므로 여기로 돌아오지 않는다
    if (error) {
      trackLoginStartFailure();
      setFailed(true);
      setLoading(false);
    }
  };

  return (
    <div className='flex w-full flex-col gap-2'>
      <Button
        variant='outline'
        size='lg'
        disabled={loading}
        onClick={handleClick}
        className='h-12 w-full gap-3 border-border bg-background text-base'
      >
        <GoogleIcon />
        {loading ? '연결 중…' : 'Google로 계속하기'}
      </Button>
      {isFailed && (
        <p role='alert' className='text-center text-sm text-destructive-text'>
          구글에 연결하지 못했어요. 잠시 뒤에 다시 시도해 주세요.
        </p>
      )}
      {isInApp && (
        <p className='text-center text-sm text-muted-foreground'>
          앱 안에서 연 화면에서는 구글 로그인이 막힐 수 있어요. 안 되면 크롬이나 사파리에서 열어 주세요.
        </p>
      )}
    </div>
  );
}
