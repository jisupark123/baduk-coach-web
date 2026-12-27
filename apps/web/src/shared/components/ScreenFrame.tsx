import type { ReactNode } from 'react';
import Link from 'next/link';

import { Logo } from '@/shared/components/Logo';
import { cn } from '@/shared/utils/css';

export type ScreenTheme = 'light' | 'dark';

type ScreenFrameProps = {
  /** 복기실과 거기로 들어가는 화면(초대 · 대기 · 입장 불가)은 dark, 그 밖은 light */
  theme: ScreenTheme;
  children: ReactNode;
  testId?: string | undefined;
};

/** 내용 하나를 가운데에 두는 화면(로그인 · 초대 · 상태 안내)의 공통 틀. 위에 홈으로 가는 로고가 있다 */
export function ScreenFrame({ theme, children, testId }: ScreenFrameProps) {
  return (
    <div
      data-testid={testId}
      data-theme={theme === 'light' ? 'light' : undefined}
      className={cn(
        'flex min-h-svh flex-col font-sans-kr break-keep',
        theme === 'light' ? 'bg-stone-50 text-stone-900' : 'bg-background text-foreground',
      )}
    >
      <header className='px-6 py-5'>
        <Link href='/'>
          <Logo theme={theme} className='text-2xl' />
        </Link>
      </header>
      <main className='flex flex-1 flex-col items-center justify-center px-4 pt-6 pb-20'>{children}</main>
    </div>
  );
}
