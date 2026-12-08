'use client';

import { useBoard } from '@/features/rooms/board/BoardProvider';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';

/**
 * 중간 착수 = 뒤 수순 절단. 되살릴 방법이 없고 **다른 참가자가 보고 있던 수순도 같이 사라지므로**
 * 실제로 잘릴 수가 있을 때만 매번 확인한다. 마지막 수에서 이어 두는 경우에는 뜨지 않는다.
 */
export function TruncateDialog() {
  const { pendingTruncate, confirmTruncate, cancelTruncate } = useBoard();

  if (!pendingTruncate) return null;

  return (
    <Dialog open onOpenChange={(open) => !open && cancelTruncate()}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{pendingTruncate.fromIndex}수 이후의 수순을 지울까요?</DialogTitle>
          <DialogDescription>
            여기에 두면 뒤에 이어져 있던 {pendingTruncate.count}수가 삭제되고 새 수로 대체됩니다. 되돌릴 수 없습니다.
          </DialogDescription>
        </DialogHeader>

        <p className='text-sm text-muted-foreground'>
          지금 수순을 남겨두고 싶다면 취소한 뒤 <span className='text-foreground'>놓아보기</span>로 검토하세요.
        </p>

        <DialogFooter>
          <Button variant='outline' onClick={cancelTruncate}>
            취소
          </Button>
          <Button className='bg-rose-500 text-white hover:bg-rose-600' onClick={confirmTruncate}>
            지우고 두기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
