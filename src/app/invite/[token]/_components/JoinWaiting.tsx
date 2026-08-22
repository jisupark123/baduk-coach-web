'use client';

import { useEffect, useState } from 'react';
import { Hourglass, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { getMyJoinStatus, type JoinRequestStatus } from '@/features/rooms/api/join-actions';
import { Button } from '@/shared/components/ui/button';

// 요청자는 아직 멤버가 아니라 방 채널(realtime)을 구독할 수 없다.
// 승인 여부는 자기 요청 행을 폴링해서 확인한다.
const POLL_INTERVAL_MS = 3000;

export function JoinWaiting({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<JoinRequestStatus | 'joined' | null>('pending');

  useEffect(() => {
    let cancelled = false;

    const timer = setInterval(async () => {
      const next = await getMyJoinStatus(roomId);

      if (cancelled) return;

      setStatus(next);

      // 승인되면 멤버로 등록되므로 방으로 들어갈 수 있다
      if (next === 'joined' || next === 'approved') router.replace(`/rooms/${roomId}`);
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [roomId, router]);

  if (status === 'rejected') {
    return (
      <div className='flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-4 text-center text-foreground'>
        <span className='flex size-20 items-center justify-center rounded-full bg-muted'>
          <XCircle className='size-9 text-rose-400' />
        </span>
        <div className='flex flex-col gap-1'>
          <h1 className='text-xl font-bold'>입장이 거부되었습니다</h1>
          <p className='text-sm text-muted-foreground'>초대 링크를 다시 열면 새로 요청할 수 있습니다.</p>
        </div>
        <Button asChild variant='outline'>
          <Link href='/rooms'>내 복기실로</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className='flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-4 text-center text-foreground'>
      <span className='flex size-20 items-center justify-center rounded-full bg-muted'>
        <Hourglass className='size-9 animate-pulse text-muted-foreground' />
      </span>
      <div className='flex flex-col gap-1'>
        <h1 className='text-xl font-bold'>방장이 입장 승인 여부를 검토 중입니다…</h1>
        <p className='text-sm text-muted-foreground'>승인되면 자동으로 복기실에 들어갑니다.</p>
      </div>
      <Button asChild variant='outline' size='sm'>
        <Link href='/rooms'>내 복기실로</Link>
      </Button>
    </div>
  );
}
