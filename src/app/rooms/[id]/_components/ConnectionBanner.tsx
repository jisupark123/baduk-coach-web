'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { LoaderCircle, WifiOff } from 'lucide-react';

import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { Button } from '@/shared/components/ui/button';

/** 순간적인 끊김에 배너가 깜빡이지 않도록, 재연결 중 상태가 이만큼 이어질 때만 띄운다 */
const RECONNECTING_DELAY_MS = 2000;

/** 마운트된 뒤 `delay` 가 지나야 children 을 그린다. 언마운트되면 대기도 같이 초기화된다 */
function Delayed({ delay, children }: { delay: number; children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setReady(true), delay);

    return () => clearTimeout(timer);
  }, [delay]);

  return ready ? children : null;
}

function Banner({ children }: { children: ReactNode }) {
  return (
    <div className='pointer-events-none fixed inset-x-0 top-3 z-30 flex justify-center px-4'>
      <div
        role='status'
        aria-live='polite'
        className='pointer-events-auto flex max-w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-lg'
      >
        {children}
      </div>
    </div>
  );
}

/**
 * 실시간 연결이 정상이 아닐 때 화면 상단 중앙에 띄우는 안내.
 * 오프라인은 즉시, 재연결 중은 2초 이상 이어질 때만 보인다.
 */
export function ConnectionBanner() {
  const { connection, reconnect } = useRoomChannel();

  if (connection === 'offline') {
    return (
      <Banner>
        <WifiOff className='size-4 shrink-0 text-rose-400' />
        <span>오프라인입니다. 연결되면 최신 상태로 맞춥니다.</span>
      </Banner>
    );
  }

  if (connection === 'reconnecting') {
    return (
      <Delayed delay={RECONNECTING_DELAY_MS}>
        <Banner>
          <LoaderCircle className='size-4 shrink-0 animate-spin text-amber-500' />
          <span>실시간 연결이 끊겼습니다. 다시 연결하는 중…</span>
          <Button variant='outline' size='sm' onClick={reconnect} className='shrink-0'>
            다시 연결
          </Button>
        </Banner>
      </Delayed>
    );
  }

  return null;
}
