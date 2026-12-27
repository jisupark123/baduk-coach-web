'use client';

import { useCallback, useState, useTransition } from 'react';
import { DoorOpen } from 'lucide-react';
import Link from 'next/link';

import { JoinWaiting } from '@/app/invite/_components/JoinWaiting';
import { requestRejoin } from '@/features/rooms/api/join-actions';
import { refreshRoom } from '@/features/rooms/api/room-query';
import { StatusScreen } from '@/shared/components/StatusScreen';
import { Alert, AlertDescription } from '@/shared/components/ui/alert';
import { Button } from '@/shared/components/ui/button';

/**
 * 자리를 오래 비워(멤버 유예 시간 `MEMBER_GRACE_MS` 초과) 방에서 내보내진 사람이 보는 화면.
 * 초대 링크는 방장만 볼 수 있으므로 링크 없이 여기서 바로 재입장을 요청한다. 방장이 승인하면 방으로 들어간다.
 */
export function RoomRejoin({ roomId, initialWaiting }: { roomId: string; initialWaiting: boolean }) {
  const [waiting, setWaiting] = useState(initialWaiting);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  // 멤버가 된 뒤 방을 다시 읽으면 RoomScreen 이 방 화면으로 바꾼다
  const enterRoom = useCallback(() => void refreshRoom(roomId), [roomId]);

  const handleRequest = () => {
    setFailed(false);

    startTransition(async () => {
      const result = await requestRejoin(roomId).catch(() => null);

      if (!result?.ok) {
        setFailed(true);

        return;
      }

      // 그 사이 이미 멤버가 됐다(다른 탭에서 승인됨) — 바로 들어간다
      if (result.status === 'joined') {
        enterRoom();

        return;
      }

      setWaiting(true);
    });
  };

  if (waiting) return <JoinWaiting roomId={roomId} onJoined={enterRoom} />;

  return (
    <StatusScreen
      theme='dark'
      testId='room-rejoin'
      icon={<DoorOpen className='size-9 text-muted-foreground' />}
      title='자리를 오래 비워 복기실에서 나왔어요'
      description='다시 들어가려면 방장의 승인이 필요해요.'
      actions={
        <div className='flex flex-col items-center gap-3'>
          {failed && (
            <Alert variant='destructive' className='max-w-sm'>
              <AlertDescription>입장을 요청하지 못했어요. 잠시 후 다시 시도해 주세요.</AlertDescription>
            </Alert>
          )}

          <div className='flex gap-2'>
            <Button asChild variant='outline'>
              <Link href='/'>홈으로</Link>
            </Button>
            <Button data-testid='rejoin-request' disabled={pending} onClick={handleRequest}>
              {pending ? '요청하는 중…' : '다시 입장 요청'}
            </Button>
          </div>
        </div>
      }
    />
  );
}
