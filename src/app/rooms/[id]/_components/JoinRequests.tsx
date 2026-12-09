'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import { Check, X } from 'lucide-react';
import { toast } from 'sonner';

import { approveJoin, rejectJoin, type PendingJoinRequest } from '@/features/rooms/api/join-actions';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';

type JoinRequestsProps = {
  roomId: string;
  requests: PendingJoinRequest[];
};

/**
 * 방장에게만 보이는 입장 요청 대기열.
 * 업로드 요청과 달리 여러 명이 동시에 기다릴 수 있어 큐로 보여준다.
 *
 * 새 요청이 들어오면 토스트로도 알린다 — 사이드바를 접어 두었거나 아래로 스크롤해 있으면 대기열을 놓친다.
 * 토스트에서 바로 허용 · 거부할 수 있다. 처음 들어올 때 이미 있던 요청은 대기열로 충분해 알리지 않는다.
 */
export function JoinRequests({ roomId, requests }: JoinRequestsProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // 이미 알린(또는 처음부터 있던) 요청 — 새로고침으로 목록이 다시 와도 같은 요청을 두 번 알리지 않는다
  const notifiedRef = useRef<Set<string> | null>(null);

  // 토스트 버튼에서도 부르므로 참조를 고정한다 (setError · startTransition 은 안정적이다)
  const handle = useCallback(
    (action: typeof approveJoin | typeof rejectJoin, requestId: string) => {
      setError(null);

      startTransition(async () => {
        const result = await action(roomId, requestId);

        if (!result.ok) {
          setError(result.error === 'room_full' ? '정원이 가득 차 더 받을 수 없습니다.' : '처리하지 못했습니다.');
        }
      });
    },
    [roomId],
  );

  useEffect(() => {
    if (notifiedRef.current === null) {
      notifiedRef.current = new Set(requests.map((request) => request.id));

      return;
    }

    const notified = notifiedRef.current;
    const pendingIds = new Set(requests.map((request) => request.id));

    for (const request of requests) {
      if (notified.has(request.id)) continue;

      notified.add(request.id);
      toast.info(`${request.nickname}님이 입장을 요청했습니다.`, {
        // 토스트 id 를 요청 id 로 두어, 다른 경로(사이드바)에서 처리되면 아래에서 닫을 수 있게 한다
        id: `join-request-${request.id}`,
        duration: 15_000,
        action: { label: '허용', onClick: () => handle(approveJoin, request.id) },
        cancel: { label: '거부', onClick: () => handle(rejectJoin, request.id) },
      });
    }

    // 처리됐거나 취소된 요청의 토스트는 닫는다 — 이미 없는 요청을 누르게 두지 않는다
    for (const id of notified) {
      if (!pendingIds.has(id)) toast.dismiss(`join-request-${id}`);
    }
  }, [requests, handle]);

  if (requests.length === 0) return null;

  return (
    <div className='flex flex-col gap-3 border-b border-border p-4'>
      <div className='flex items-center gap-2'>
        <span className='text-xs tracking-tight text-muted-foreground uppercase'>입장 요청</span>
        <span className='flex size-5 items-center justify-center rounded-full bg-sky-500 text-xs font-medium text-white'>
          {requests.length}
        </span>
      </div>

      {requests.map((request) => (
        <div key={request.id} className='flex items-center justify-between gap-2'>
          <div className='flex min-w-0 items-center gap-2'>
            <Avatar size='sm'>
              {request.avatarUrl && <AvatarImage src={request.avatarUrl} alt={request.nickname} />}
              <AvatarFallback>{request.nickname.trim().charAt(0) || '기'}</AvatarFallback>
            </Avatar>
            <span className='truncate text-sm'>{request.nickname}</span>
          </div>

          <div className='flex shrink-0 gap-1'>
            <Button
              size='icon'
              className='size-7 bg-sky-500 text-white hover:bg-sky-600'
              title='입장 허용'
              disabled={pending}
              onClick={() => handle(approveJoin, request.id)}
            >
              <Check className='size-3.5' />
            </Button>
            <Button
              variant='ghost'
              size='icon'
              className='size-7 text-rose-400'
              title='거부'
              disabled={pending}
              onClick={() => handle(rejectJoin, request.id)}
            >
              <X className='size-3.5' />
            </Button>
          </div>
        </div>
      ))}

      {error && <p className='text-xs text-rose-400'>{error}</p>}
    </div>
  );
}
