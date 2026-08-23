'use client';

import { GitBranch, X } from 'lucide-react';

import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/**
 * 놓아보기(변화도) 진입 · 종료.
 *
 * 변화도는 방 전체가 함께 들어가는 **공유 분기**다. 누가 켜면 모두의 화면이 분기로 넘어가고,
 * 누가 끄면 모두가 원본으로 돌아온다. 분기는 휴발성이라 끄는 순간 통째로 사라진다.
 */
export function VariationTools({ members }: { members: RoomMemberWithProfile[] }) {
  const { canPlay } = useRoomState();
  const { isActive, startedBy, enter, exit, isPending } = useVariation();

  const starter = members.find((member) => member.userId === startedBy);

  return (
    <div className='flex flex-col gap-3 border-b border-border p-4'>
      <div className='text-xs tracking-tight text-muted-foreground uppercase'>놓아보기</div>

      <Button
        size='sm'
        variant={isActive ? 'default' : 'secondary'}
        disabled={!canPlay || isPending}
        onClick={isActive ? exit : enter}
        className={cn('h-9 w-full rounded-xl', isActive && 'bg-blue-500 text-white hover:bg-blue-600')}
      >
        {isActive ? <X className='size-4' /> : <GitBranch className='size-4' />}
        {isActive ? '놓아보기 끝내기' : '놓아보기'}
      </Button>

      <p className='text-xs text-muted-foreground'>
        {isActive
          ? `${starter?.nickname ?? '누군가'}님이 시작했습니다. 끝내면 변화도는 사라지고 원본 수순으로 돌아갑니다.`
          : '현재 수순에서 갈라져 함께 두어 봅니다. 원본 기보는 바뀌지 않습니다.'}
      </p>
    </div>
  );
}
