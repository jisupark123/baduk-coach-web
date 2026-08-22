'use client';

import { Crown } from 'lucide-react';

import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';

// 아바타로 직접 노출할 최대 인원. 나머지는 +N 으로 접는다.
const MAX_VISIBLE = 5;

const initialOf = (nickname: string) => nickname.trim().charAt(0) || '기';

function MemberAvatar({ member }: { member: RoomMemberWithProfile }) {
  return (
    // 테두리 색이 곧 이 사람의 커서·변화도 돌 링 색이다 (room_members.color 단일 출처)
    <Avatar
      size='sm'
      className='cursor-pointer ring-2'
      style={{ '--tw-ring-color': member.color } as React.CSSProperties}
    >
      {member.avatarUrl && <AvatarImage src={member.avatarUrl} alt={member.nickname} />}
      <AvatarFallback className='text-white' style={{ backgroundColor: member.color }}>
        {initialOf(member.nickname)}
      </AvatarFallback>
    </Avatar>
  );
}

export function MemberStack({ members, meId }: { members: RoomMemberWithProfile[]; meId: string }) {
  const visible = members.slice(0, MAX_VISIBLE);
  const hidden = members.slice(MAX_VISIBLE);

  return (
    <div className='flex items-center -space-x-2'>
      {visible.map((member) => (
        <Popover key={member.userId}>
          <PopoverTrigger asChild>
            <button type='button' className='rounded-full'>
              <MemberAvatar member={member} />
            </button>
          </PopoverTrigger>
          <PopoverContent align='start' className='w-auto p-3'>
            <div className='flex items-center gap-2'>
              <span className='size-2 rounded-full' style={{ backgroundColor: member.color }} />
              <span className='text-sm font-semibold'>
                {member.nickname}
                {member.userId === meId && ' (나)'}
              </span>
              {member.isOwner && <Crown className='size-3.5 text-amber-500' />}
            </div>
          </PopoverContent>
        </Popover>
      ))}

      {hidden.length > 0 && (
        <Popover>
          <PopoverTrigger asChild>
            <button
              type='button'
              className='flex size-6 items-center justify-center rounded-full bg-muted text-xs text-foreground'
            >
              +{hidden.length}
            </button>
          </PopoverTrigger>
          <PopoverContent align='start' className='flex w-auto flex-col gap-2 p-3'>
            {hidden.map((member) => (
              <div key={member.userId} className='flex items-center gap-2'>
                <span className='size-2 rounded-full' style={{ backgroundColor: member.color }} />
                <span className='text-sm font-medium'>{member.nickname}</span>
              </div>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
