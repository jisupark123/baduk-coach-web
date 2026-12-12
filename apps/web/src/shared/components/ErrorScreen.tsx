'use client';

import { useEffect, useTransition } from 'react';
import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';

type ErrorScreenProps = {
  /** error.tsx 가 받는 props 그대로 */
  error: Error & { digest?: string };
  reset: () => void;
  title: string;
  description: string;
};

/** error.tsx 공용 화면. 라우트마다 다른 건 문구뿐이고, 재시도 · 홈으로 동작은 같다 */
export function ErrorScreen({ error, reset, title, description }: ErrorScreenProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    // 원문은 화면에 노출하지 않고 콘솔에만 남긴다
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      icon={<TriangleAlert className='size-9 text-amber-500' />}
      title={title}
      description={description}
      actions={
        <div className='flex gap-2'>
          <Button
            disabled={pending}
            onClick={() =>
              // 서버 컴포넌트 오류는 reset 만으로는 다시 fetch 하지 않는다. refresh 로 서버에서 다시 그린다
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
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
