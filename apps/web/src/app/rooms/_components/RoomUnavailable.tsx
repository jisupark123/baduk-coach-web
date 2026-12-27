import { DoorClosed } from 'lucide-react';
import Link from 'next/link';

import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';

/** 방이 없거나 참가자가 아닐 때. 둘을 가르지 않아야 방이 있는지 드러나지 않는다 */
export function RoomUnavailable() {
  return (
    <StatusScreen
      theme='dark'
      testId='room-unavailable'
      icon={<DoorClosed className='size-9 text-muted-foreground' />}
      title='복기실에 들어갈 수 없어요'
      description='참가자가 모두 떠나 종료된 복기실이거나, 이 방의 참가자가 아니에요.'
      actions={
        <Button asChild variant='outline'>
          <Link href='/'>홈으로</Link>
        </Button>
      }
    />
  );
}
