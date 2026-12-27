import { SearchX } from 'lucide-react';
import Link from 'next/link';

import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';

export default function NotFound() {
  return (
    <StatusScreen
      theme='light'
      testId='page-not-found'
      icon={<SearchX className='size-9 text-muted-foreground' />}
      title='페이지를 찾을 수 없어요'
      description='주소가 잘못되었거나 삭제된 페이지예요.'
      actions={
        <Button asChild variant='outline'>
          <Link href='/'>홈으로</Link>
        </Button>
      }
    />
  );
}
