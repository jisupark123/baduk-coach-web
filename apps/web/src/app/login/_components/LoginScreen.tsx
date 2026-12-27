'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { GoogleLoginButton } from '@/features/auth/components/GoogleLoginButton';
import { QaLoginButton } from '@/features/auth/components/QaLoginButton';
import { safeNextPath } from '@/features/auth/safe-next';
import { useMyAccount } from '@/features/auth/useMyAccount';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';

export function LoginScreen({ qaLoginEnabled }: { qaLoginEnabled: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeNext = safeNextPath(searchParams.get('next'));
  const hasError = searchParams.has('error');
  const { data: account, isPending } = useMyAccount();

  const isGuest = account?.profile.is_guest ?? false;
  // 게스트는 "로그인한 상태"지만 여기로 올 이유가 있다 — 정식 계정으로 올라서려는 참이다
  const isMember = Boolean(account) && !isGuest;

  useEffect(() => {
    if (isMember) router.replace(safeNext);
  }, [isMember, router, safeNext]);

  if (isPending || isMember) return <div className='min-h-screen bg-background' />;

  return (
    <div className='flex min-h-screen flex-col items-center justify-center bg-background px-4 text-foreground'>
      <div className='flex w-full max-w-sm flex-col gap-8'>
        <div className='flex flex-col gap-2 text-center'>
          <h1 className='text-2xl font-bold tracking-tight'>로그인</h1>
          <p className='text-sm text-muted-foreground'>
            {isGuest
              ? '로그인하면 복기실을 직접 만들고, 다른 기기에서도 같은 계정으로 들어올 수 있습니다.'
              : '복기실을 만들고 함께 두려면 로그인이 필요합니다.'}
          </p>
        </div>

        {hasError && (
          <Alert variant='destructive'>
            <AlertDescription>로그인에 실패했습니다. 다시 시도해 주세요.</AlertDescription>
          </Alert>
        )}

        {isGuest && (
          <Alert>
            <AlertDescription>
              지금 참여 중인 복기실은 게스트 자격으로 이어집니다. 로그인하면 새 계정이 되어 다시 입장을 요청해야 합니다.
            </AlertDescription>
          </Alert>
        )}

        <GoogleLoginButton next={safeNext} />

        {qaLoginEnabled && (
          <div className='flex flex-col gap-2'>
            <QaLoginButton next={safeNext} />
            <p className='text-center text-xs text-muted-foreground'>로컬 개발 환경에서만 보입니다.</p>
          </div>
        )}
      </div>
    </div>
  );
}
