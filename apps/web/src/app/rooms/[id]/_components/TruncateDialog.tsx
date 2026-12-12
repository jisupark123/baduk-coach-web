'use client';

import { GitBranch } from 'lucide-react';

import { useBoard } from '@/features/rooms/board/BoardProvider';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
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
 *
 * 착수 모드에서만 뜬다. 놓아보기의 중간 착수는 휴발성 분기라 확인 없이 바로 뒤 수순을 대체한다.
 * 원본을 남기고 싶은 사용자를 위해 "놓아보기로 두기"를 기본 동작으로 두고, 누른 자리를 참고도 첫 수로 넘긴다.
 */
export function TruncateDialog() {
  const { pendingTruncate, confirmTruncate, cancelTruncate } = useBoard();
  const { enter } = useVariation();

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
          지금 수순을 남겨두고 싶다면 <span className='text-foreground'>놓아보기로 두기</span>를 고르세요. 누른 자리가
          참고도의 첫 수가 됩니다.
        </p>

        <DialogFooter>
          <Button variant='outline' onClick={cancelTruncate}>
            취소
          </Button>
          <Button
            variant='outline'
            className='border-rose-400 text-rose-400 hover:text-rose-300'
            onClick={confirmTruncate}
          >
            지우고 두기
          </Button>
          <Button
            onClick={() => {
              const { coord } = pendingTruncate;

              cancelTruncate();
              enter(coord);
            }}
          >
            <GitBranch className='size-4' />
            놓아보기로 두기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
