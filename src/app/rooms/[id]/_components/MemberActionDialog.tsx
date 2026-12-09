'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';

import { kickMember, transferOwnership } from '@/features/rooms/api/actions';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';

/** 확인창을 거치는 위험한 참가자 관리 동작 */
export type MemberAction = { type: 'transfer' | 'kick'; member: RoomMemberWithProfile };

type MemberActionDialogProps = {
  /** null 이면 닫혀 있다 */
  action: MemberAction | null;
  onClose: () => void;
};

/** 서버 액션을 돌리고, 실패(결과 not ok · 예외)하면 토스트로 알린다 */
const runAction = async (action: () => Promise<{ ok: boolean }>, failMessage: string) => {
  try {
    const result = await action();

    if (!result.ok) toast.error(failMessage);
  } catch {
    toast.error(failMessage);
  }
};

/**
 * 방장 위임 · 추방 확인창.
 * 되돌릴 수 없으므로(위임은 상대가 돌려줘야 하고, 추방은 재입장 요청이 필요하다) 확인창을 거친다.
 */
export function MemberActionDialog({ action, onClose }: MemberActionDialogProps) {
  const { roomId } = useRoomState();
  const [pending, startTransition] = useTransition();

  const confirm = () => {
    if (!action) return;

    const { type, member } = action;

    startTransition(async () => {
      if (type === 'transfer') {
        await runAction(() => transferOwnership(roomId, member.userId), '방장을 넘기지 못했습니다.');
      } else {
        await runAction(() => kickMember(roomId, member.userId), '참가자를 내보내지 못했습니다.');
      }

      onClose();
    });
  };

  return (
    <Dialog open={action !== null} onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>
            {action?.type === 'transfer'
              ? `${action.member.nickname}님에게 방장을 넘길까요?`
              : `${action?.member.nickname}님을 내보낼까요?`}
          </DialogTitle>
          <DialogDescription>
            {action?.type === 'transfer'
              ? '방장 권한(초대 · 참가자 관리 · 잠금)이 넘어가며, 상대가 다시 넘겨주기 전에는 되찾을 수 없습니다.'
              : '내보낸 참가자는 초대 링크로 입장을 다시 요청하고 승인받아야 돌아올 수 있습니다.'}
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button variant='outline' disabled={pending} onClick={onClose}>
            취소
          </Button>
          <Button className='bg-rose-500 text-white hover:bg-rose-600' disabled={pending} onClick={confirm}>
            {action?.type === 'transfer' ? '넘기기' : '내보내기'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
