import { SearchX } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/shared/components/ui/button';

export default function NotFound() {
  return (
    <div className='flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-4 text-center text-foreground'>
      <span className='flex size-20 items-center justify-center rounded-full bg-muted'>
        <SearchX className='size-9 text-muted-foreground' />
      </span>
      <div className='flex flex-col gap-1'>
        <h1 className='text-xl font-bold'>페이지를 찾을 수 없습니다</h1>
        <p className='text-sm text-muted-foreground'>주소가 잘못되었거나 삭제된 페이지입니다.</p>
      </div>
      <Button asChild variant='outline'>
        <Link href='/'>홈으로</Link>
      </Button>
    </div>
  );
}
