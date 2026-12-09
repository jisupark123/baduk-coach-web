'use client';

import { Crown } from 'lucide-react';

import { MemberIcon } from '@/app/rooms/[id]/_components/MemberIcon';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { cn } from '@/shared/utils/css';

// 아바타로 직접 노출할 최대 인원. 나머지는 +N 으로 접는다.
const MAX_VISIBLE = 5;

function MemberAvatar({ member, online }: { member: RoomMemberWithProfile; online: boolean }) {
  return (
    // 배경색이 곧 이 사람의 커서·변화도 돌 링 색이다 (room_members.color 단일 출처).
    // 겹쳐 쌓이므로 바탕색 테두리로 서로 구분한다
    <MemberIcon color={member.color} className={cn('ring-2 ring-background', !online && 'opacity-40 grayscale')} />
  );
}

export function MemberStack({ members }: { members: RoomMemberWithProfile[] }) {
  // 멤버 목록의 진실은 DB(room_members), 접속 여부의 진실은 Presence 다
  const { onlineIds } = useRoomChannel();
  const { meId } = useRoomState();

  const visible = members.slice(0, MAX_VISIBLE);
  const hidden = members.slice(MAX_VISIBLE);

  return (
    <div className='flex items-center -space-x-2'>
      {visible.map((member) => (
        <Popover key={member.userId}>
          {/* 눌러서 정보를 볼 수 있지만 커서는 바꾸지 않는다 */}
          <PopoverTrigger asChild>
            <button type='button' className='cursor-default rounded-full'>
              <MemberAvatar member={member} online={onlineIds.has(member.userId)} />
            </button>
          </PopoverTrigger>
          <PopoverContent align='start' className='w-auto p-3'>
            <div className='flex items-center gap-2'>
              <MemberIcon color={member.color} size='sm' />
              <span className='text-sm font-semibold'>
                {member.nickname}
                {member.userId === meId && ' (나)'}
              </span>
              {member.isOwner && <Crown className='size-3.5 text-amber-500' />}
            </div>
            {!onlineIds.has(member.userId) && <p className='mt-1 text-xs text-muted-foreground'>오프라인</p>}
          </PopoverContent>
        </Popover>
      ))}

      {hidden.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type='button'
              className='flex size-6 cursor-default items-center justify-center rounded-full bg-muted text-xs text-foreground ring-2 ring-background'
            >
              +{hidden.length}
            </button>
          </PopoverTrigger>
          <PopoverContent align='start' className='flex w-auto flex-col gap-2 p-3'>
            {hidden.map((member) => (
              <div
                key={member.userId}
                className={cn('flex items-center gap-2', !onlineIds.has(member.userId) && 'opacity-40')}
              >
                <MemberIcon color={member.color} size='sm' />
                <span className='text-sm font-medium'>{member.nickname}</span>
              </div>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
