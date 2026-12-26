'use client';

import { useEffect, useState } from 'react';
import { Hourglass, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { getMyJoinStatus, type JoinRequestStatus } from '@/features/rooms/api/join-actions';
import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';

// 요청자는 아직 멤버가 아니라 방 채널(realtime)을 구독할 수 없다.
// 승인 여부는 자기 요청 행을 폴링해서 확인한다.
const POLL_INTERVAL_MS = 3000;

type JoinWaitingProps = {
  roomId: string;
  /** 승인됐을 때 할 일. 기본은 방으로 이동 — 이미 방 URL 에 있는 화면(재입장 요청)은 직접 다시 받는다 */
  onJoined?: () => void;
};

export function JoinWaiting({ roomId, onJoined }: JoinWaitingProps) {
  const router = useRouter();
  const [status, setStatus] = useState<JoinRequestStatus | 'joined' | null>('pending');

  useEffect(() => {
    let cancelled = false;

    const timer = setInterval(async () => {
      const next = await getMyJoinStatus(roomId);

      if (cancelled) return;

      setStatus(next);

      // 승인되면 멤버로 등록되므로 방으로 들어갈 수 있다
      if (next === 'joined' || next === 'approved') {
        if (onJoined) onJoined();
        else router.replace(`/rooms/${roomId}`);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [roomId, router, onJoined]);

  if (status === 'rejected') {
    return (
      <StatusScreen
        icon={<XCircle className='size-9 text-rose-400' />}
        title='입장이 거부되었습니다'
        description='초대 링크를 다시 열면 새로 요청할 수 있습니다.'
        actions={
          <Button asChild variant='outline'>
            <Link href='/'>홈으로</Link>
          </Button>
        }
      />
    );
  }

  return (
    <StatusScreen
      testId='join-waiting'
      icon={<Hourglass className='size-9 animate-pulse text-muted-foreground' />}
      title='방장이 입장 승인 여부를 검토 중입니다…'
      description='승인되면 자동으로 복기실에 들어갑니다.'
      actions={
        <Button asChild variant='outline' size='sm'>
          <Link href='/'>홈으로</Link>
        </Button>
      }
    />
  );
}
