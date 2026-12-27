'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

import { GoogleLoginButton } from '@/features/auth/components/GoogleLoginButton';
import { QaLoginButton } from '@/features/auth/components/QaLoginButton';
import { QA_DEFAULT_NAME } from '@/features/auth/qa-login';
import { safeNextPath } from '@/features/auth/safe-next';
import { useMyAccount } from '@/features/auth/useMyAccount';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';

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

  if (isPending || isMember) return <div data-theme='light' className='min-h-svh bg-stone-50' />;

  return (
    <ScreenFrame theme='light'>
      <div className='flex w-full max-w-md flex-col gap-6 rounded-2xl border border-stone-200 bg-white p-6 sm:p-9'>
        <div className='flex flex-col gap-3 text-center'>
          <h1 className='font-serif-kr text-3xl font-bold'>로그인</h1>
          <p className='leading-7 text-balance text-stone-600'>
            {isGuest ? (
              '로그인하면 다른 기기에서도 같은 계정으로 들어올 수 있어요.'
            ) : (
              <>
                수업에 초대받았다면
                <br />
                로그인 없이 받은 링크로 들어오세요.
              </>
            )}
          </p>
        </div>

        {hasError && (
          <Alert variant='destructive' data-testid='login-error'>
            <AlertDescription>로그인하지 못했어요. 다시 시도해 주세요.</AlertDescription>
          </Alert>
        )}

        {isGuest && (
          <Alert>
            <AlertDescription>
              지금 참여 중인 복기실은 게스트로 들어와 있어요. 로그인하면 새 계정이 되어 다시 입장을 요청해야 해요.
            </AlertDescription>
          </Alert>
        )}

        <GoogleLoginButton next={safeNext} />

        {/* 초대에서 온 사람은 로그인을 그만두고 게스트로 들어갈 수 있어야 한다 */}
        {safeNext.startsWith('/invite?') && (
          <Button asChild variant='ghost' size='lg' className='h-12 text-base'>
            <Link href={safeNext}>초대 화면으로 돌아가기</Link>
          </Button>
        )}

        {qaLoginEnabled && (
          <div className='flex flex-col gap-2'>
            <QaLoginButton as={QA_DEFAULT_NAME} label='테스트 계정으로 로그인 (QA)' next={safeNext} />
            <QaLoginButton as='admin' label='관리자로 로그인 (QA)' next={safeNext} />
            <p className='text-center text-xs text-muted-foreground'>로컬 개발 환경에서만 보여요.</p>
          </div>
        )}
      </div>
    </ScreenFrame>
  );
}
