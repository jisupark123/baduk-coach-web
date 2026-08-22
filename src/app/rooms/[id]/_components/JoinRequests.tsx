'use client';

import { useState, useTransition } from 'react';
import { Check, X } from 'lucide-react';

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
 */
export function JoinRequests({ roomId, requests }: JoinRequestsProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (requests.length === 0) return null;

  const handle = (action: typeof approveJoin | typeof rejectJoin, requestId: string) => {
    setError(null);

    startTransition(async () => {
      const result = await action(roomId, requestId);

      if (!result.ok) {
        setError(result.error === 'room_full' ? '정원이 가득 차 더 받을 수 없습니다.' : '처리하지 못했습니다.');
      }
    });
  };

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
