'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';

import { leaveRoom } from '@/features/rooms/api/actions';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { pickSuccessor } from '@/features/rooms/succession';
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

type RoomExitProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roomId: string;
  members: RoomMemberWithProfile[];
  meId: string;
  isOwner: boolean;
};

const isRedirectError = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'digest' in error &&
  typeof error.digest === 'string' &&
  error.digest.startsWith('NEXT_REDIRECT');

/**
 * 방 나가기 확인창. 되돌릴 수 없으므로 확인을 거친다. 여는 버튼은 설정 모달(`RoomSettings`)에 있다.
 *
 * 방을 직접 지우는 버튼은 두지 않는다 — 마지막 사람이 나가면 방이 자동으로 지워진다(`leave_room` RPC).
 * 방장은 나갈 때 항상 다른 멤버에게 넘어가므로 마지막에 남는 사람은 늘 방장이고, 그가 나가면 방이 삭제된다.
 *
 * 성공하면 서버 액션이 redirect('/') 를 던지므로 여기서 따로 이동하지 않는다.
 * 방장이 나가면 방장이 다른 멤버에게 넘어간다 — 온라인인 editor 를 우선하고 없으면 본인 외 첫 멤버.
 */
export function RoomExit({ open, onOpenChange, roomId, members, meId, isOwner }: RoomExitProps) {
  const { onlineIds } = useRoomChannel();
  const { setExiting } = useRoomState();
  const [pending, startTransition] = useTransition();

  const others = members.filter((member) => member.userId !== meId);
  const successorId = isOwner
    ? (pickSuccessor({ members, onlineIds, ownerId: meId }) ?? others[0]?.userId ?? null)
    : null;
  const successor = members.find((member) => member.userId === successorId);

  const leaveDescription = !isOwner
    ? '다시 들어오려면 초대 링크로 입장을 다시 요청해야 합니다.'
    : successor
      ? `방장은 ${successor.nickname}님에게 넘어갑니다.`
      : '혼자 남은 방이라 나가면 복기실과 기보가 모두 삭제됩니다.';

  const failMessage = '방에서 나가지 못했습니다.';

  const confirm = () =>
    startTransition(async () => {
      // 나가는 동안 들어오는 members 이벤트가 "방이 사라졌다"로 해석돼 redirect 와 경합하지 않게 한다
      setExiting(true);

      try {
        const result = await leaveRoom(roomId, successorId ?? undefined);

        // 성공이면 redirect 가 먼저 처리된다. 여기 도달했다면 실패다
        if (result && !result.ok) {
          setExiting(false);
          toast.error(failMessage);
        }
      } catch (error) {
        // 서버 액션의 redirect 는 예외로 전달된다. 삼키면 이동하지 못한다
        if (isRedirectError(error)) throw error;

        setExiting(false);
        toast.error(failMessage);
      }
    });

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !pending && onOpenChange(false)}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>방에서 나갈까요?</DialogTitle>
          <DialogDescription>{leaveDescription}</DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button variant='outline' disabled={pending} onClick={() => onOpenChange(false)}>
            취소
          </Button>
          <Button className='bg-rose-500 text-white hover:bg-rose-600' disabled={pending} onClick={confirm}>
            나가기
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
