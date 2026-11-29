'use client';

import { useState, useTransition } from 'react';
import { LogOut, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import { deleteRoom, leaveRoom } from '@/features/rooms/api/actions';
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
  roomId: string;
  members: RoomMemberWithProfile[];
  meId: string;
  isOwner: boolean;
};

type Action = 'leave' | 'delete';

const isRedirectError = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'digest' in error &&
  typeof error.digest === 'string' &&
  error.digest.startsWith('NEXT_REDIRECT');

/**
 * 방 나가기 · 방 삭제(방장만). 둘 다 되돌릴 수 없으므로 확인창을 거친다.
 *
 * 성공하면 서버 액션이 redirect('/') 를 던지므로 여기서 따로 이동하지 않는다.
 * 방장이 나가면 방장이 다른 멤버에게 넘어간다 — 온라인인 editor 를 우선하고 없으면 본인 외 첫 멤버.
 */
export function RoomExit({ roomId, members, meId, isOwner }: RoomExitProps) {
  const { onlineIds } = useRoomChannel();
  const { setExiting } = useRoomState();
  const [action, setAction] = useState<Action | null>(null);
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

  const failMessage = action === 'delete' ? '방을 삭제하지 못했습니다.' : '방에서 나가지 못했습니다.';

  const confirm = () =>
    startTransition(async () => {
      // 나가는 동안 들어오는 members 이벤트가 "방이 사라졌다"로 해석돼 redirect 와 경합하지 않게 한다
      setExiting(true);

      try {
        const result =
          action === 'delete' ? await deleteRoom(roomId) : await leaveRoom(roomId, successorId ?? undefined);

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
    <>
      <div className='flex flex-col gap-2'>
        <Button variant='outline' size='sm' className='w-full gap-1.5' onClick={() => setAction('leave')}>
          <LogOut className='size-3.5' />방 나가기
        </Button>
        {isOwner && (
          <Button
            variant='outline'
            size='sm'
            className='w-full gap-1.5 text-rose-400 hover:text-rose-400'
            onClick={() => setAction('delete')}
          >
            <Trash2 className='size-3.5' />방 삭제
          </Button>
        )}
      </div>

      <Dialog open={action !== null} onOpenChange={(open) => !open && !pending && setAction(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>{action === 'delete' ? '방을 삭제할까요?' : '방에서 나갈까요?'}</DialogTitle>
            <DialogDescription>
              {action === 'delete' ? '기보와 참가자 정보가 모두 사라지며 되돌릴 수 없습니다.' : leaveDescription}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button variant='outline' disabled={pending} onClick={() => setAction(null)}>
              취소
            </Button>
            <Button className='bg-rose-500 text-white hover:bg-rose-600' disabled={pending} onClick={confirm}>
              {action === 'delete' ? '삭제' : '나가기'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
