import { DoorClosed } from 'lucide-react';
import Link from 'next/link';

import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';

export default function RoomNotFound() {
  return (
    <StatusScreen
      testId='room-unavailable'
      icon={<DoorClosed className='size-9 text-muted-foreground' />}
      title='복기실에 들어갈 수 없습니다'
      description='참가자가 모두 떠나 종료된 복기실이거나, 이 방의 참가자가 아닙니다.'
      actions={
        <Button asChild variant='outline'>
          <Link href='/'>홈으로</Link>
        </Button>
      }
    />
  );
}
