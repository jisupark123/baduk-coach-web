'use client';

import { useDocument } from '@yorkie-js/react';
import { User } from 'lucide-react';

import type { Presence } from '@/features/presence/presence.type';
import { Avatar, AvatarFallback } from '@/shared/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';

// 화면에 별도 아이콘으로 최대로 표시할 동시 접속자 수 (본인 제외)
const MAX_PEER_VIEW = 3;

export function ProfileStack() {
  const { presences } = useDocument<unknown, Presence>();

  if (!presences) return null;

  // presences 배열의 첫 번째 요소는 일반적으로 로컬 사용자(나)의 접속 정보입니다.
  // 이 외의 요소들은 접속 중인 다른 사용자(Peers)들의 정보로 분리합니다.
  const myPresence = presences.length > 0 ? presences[0] : null;
  const peers = presences.length > 1 ? presences.slice(1) : [];

  return (
    <div className='flex items-center -space-x-2'>
      {/* 로컬 사용자(나)의 프로필 아바타 렌더링 */}
      {myPresence && (
        <Popover>
          <PopoverTrigger asChild>
            <Avatar className='h-7 w-7 cursor-pointer'>
              <AvatarFallback className='text-white' style={{ backgroundColor: myPresence.presence.color }}>
                <User size={14} strokeWidth={2.5} />
              </AvatarFallback>
            </Avatar>
          </PopoverTrigger>
          <PopoverContent className='w-auto p-3'>
            <div className='flex flex-col gap-2'>
              <span className='text-sm font-semibold'>{myPresence.presence.name} (me)</span>
            </div>
          </PopoverContent>
        </Popover>
      )}

      {/* 다른 사용자들(Peers)의 프로필 아바타를 MAX_PEER_VIEW 개수만큼만 잘라 렌더링 */}
      {peers.slice(0, MAX_PEER_VIEW).map((peer) => (
        <Popover key={peer.clientID}>
          <PopoverTrigger asChild>
            <Avatar className='h-7 w-7 cursor-pointer'>
              <AvatarFallback className='text-white' style={{ backgroundColor: peer.presence.color }}>
                <User size={14} strokeWidth={2.5} />
              </AvatarFallback>
            </Avatar>
          </PopoverTrigger>
          <PopoverContent className='w-auto p-3'>
            <span className='text-sm font-semibold'>{peer.presence.name}</span>
          </PopoverContent>
        </Popover>
      ))}

      {/* 남은 사용자 수가 존재하면, 숫자(+N) 형태의 추가 아바타로 모아서 보여줍니다. */}
      {peers.length > MAX_PEER_VIEW && (
        <Popover>
          <PopoverTrigger asChild>
            <Avatar className='h-7 w-7 cursor-pointer border-2 border-background bg-muted ring-2'>
              <AvatarFallback className='text-xs text-foreground'>+{peers.length - MAX_PEER_VIEW}</AvatarFallback>
            </Avatar>
          </PopoverTrigger>
          <PopoverContent className='flex w-auto flex-col gap-2 p-3'>
            {peers.slice(MAX_PEER_VIEW).map((peer) => (
              <div key={peer.clientID} className='flex items-center gap-2'>
                <div className='h-4 w-4 rounded-full' style={{ backgroundColor: peer.presence.color }} />
                <span className='text-sm font-medium'>{peer.presence.name}</span>
              </div>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
