import { DoorClosed } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/shared/components/ui/button';

export default function RoomNotFound() {
  return (
    <div className='flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-4 text-center text-foreground'>
      <span className='flex size-20 items-center justify-center rounded-full bg-muted'>
        <DoorClosed className='size-9 text-muted-foreground' />
      </span>
      <div className='flex flex-col gap-1'>
        <h1 className='text-xl font-bold'>복기실에 들어갈 수 없습니다</h1>
        <p className='text-sm text-muted-foreground'>
          참가자가 모두 떠나 종료된 복기실이거나, 이 방의 참가자가 아닙니다.
        </p>
      </div>
      <Button asChild variant='outline'>
        <Link href='/'>홈으로</Link>
      </Button>
    </div>
  );
}
