'use client';

import { useEffect, useTransition } from 'react';
import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Button } from '@/shared/components/ui/button';

export default function RoomError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    // 원문은 화면에 노출하지 않고 콘솔에만 남긴다
    console.error(error);
  }, [error]);

  return (
    <div className='flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-4 text-center text-foreground'>
      <span className='flex size-20 items-center justify-center rounded-full bg-muted'>
        <TriangleAlert className='size-9 text-amber-500' />
      </span>
      <div className='flex flex-col gap-1'>
        <h1 className='text-xl font-bold'>복기실을 불러오지 못했습니다</h1>
        <p className='text-sm text-muted-foreground'>네트워크 상태를 확인하고 다시 시도해 주세요.</p>
      </div>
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
    </div>
  );
}
