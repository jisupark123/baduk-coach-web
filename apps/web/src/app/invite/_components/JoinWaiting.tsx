'use client';

import { useEffect, useRef, useState } from 'react';
import { DoorClosed, Hourglass, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import { track } from '@/features/analytics/track';
import { getMyJoinStatus, type JoinRequestStatus } from '@/features/rooms/api/join-actions';
import { StatusScreen } from '@/shared/components/StatusScreen';
import { Button } from '@/shared/components/ui/button';
import { roomPath } from '@/shared/utils/paths';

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
  const isResultTrackedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const startedAt = performance.now();

    // 결과가 나온 뒤에도 화면이 바뀔 때까지 폴링이 이어지므로 한 번만 기록한다
    const trackResult = (result: 'approved' | 'rejected') => {
      if (isResultTrackedRef.current) return;

      isResultTrackedRef.current = true;
      track({
        kind: 'room_join_result',
        props: { result, wait_ms: Math.round(performance.now() - startedAt) },
      });
    };

    const timer = setInterval(async () => {
      // 연결이 잠깐 끊겨 읽지 못했으면 지금 화면을 그대로 두고 다음 차례에 다시 읽는다
      const next = await getMyJoinStatus(roomId).catch(() => undefined);

      if (cancelled || next === undefined) return;

      setStatus(next);
      if (next === 'rejected') trackResult('rejected');

      // 승인되면 멤버로 등록되므로 방으로 들어갈 수 있다
      if (next === 'joined' || next === 'approved') {
        trackResult('approved');
        if (onJoined) onJoined();
        else router.replace(roomPath(roomId));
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
        theme='dark'
        icon={<XCircle className='size-9 text-rose-400' />}
        title='입장이 거부되었어요'
        description='초대 링크를 다시 열면 새로 요청할 수 있어요.'
        actions={
          <Button asChild variant='outline'>
            <Link href='/'>홈으로</Link>
          </Button>
        }
      />
    );
  }

  if (status === null) {
    return (
      <StatusScreen
        theme='dark'
        testId='join-gone'
        icon={<DoorClosed className='size-9 text-muted-foreground' />}
        title='입장 요청이 사라졌어요'
        description='복기실이 종료되었을 수 있어요. 방장에게 확인해 주세요.'
        actions={
          <Button asChild variant='outline'>
            <Link href='/'>홈으로</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <TrackOnMount event={{ kind: 'room_join_waiting', props: {} }} />
      <StatusScreen
        theme='dark'
        testId='join-waiting'
        icon={<Hourglass className='size-9 animate-pulse text-muted-foreground' />}
        title='방장이 입장 승인 여부를 검토 중이에요…'
        description='승인되면 자동으로 복기실에 들어가요.'
        actions={
          <Button asChild variant='outline' size='sm'>
            <Link href='/'>홈으로</Link>
          </Button>
        }
      />
    </>
  );
}
