'use client';

import { useEffect } from 'react';
import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';

import type { ScreenTheme } from '@/shared/components/ScreenFrame';
import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';

type ErrorScreenProps = {
  /** error.tsx 가 받는 props 그대로 */
  error: Error & { digest?: string };
  reset: () => void;
  theme: ScreenTheme;
  title: string;
  description: string;
};

/** error.tsx 공용 화면. 라우트마다 다른 건 문구뿐이고, 재시도 · 홈으로 동작은 같다 */
export function ErrorScreen({ error, reset, theme, title, description }: ErrorScreenProps) {
  const queryErrors = useQueryErrorResetBoundary();

  useEffect(() => {
    // 원문은 화면에 노출하지 않고 콘솔에만 남긴다
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      theme={theme}
      icon={<TriangleAlert className='size-9 text-amber-500' />}
      title={title}
      description={description}
      actions={
        <div className='flex gap-2'>
          <Button
            onClick={() => {
              // 읽지 못한 조회는 reset 만으로는 다시 읽지 않는다. 실패를 지워야 다시 그릴 때 읽는다
              queryErrors.reset();
              reset();
            }}
          >
            다시 시도
          </Button>
          <Button asChild variant='outline'>
            <Link href='/'>홈으로</Link>
          </Button>
        </div>
      }
    />
  );
}
