'use client';

import { useBoard } from '@/features/rooms/board/BoardProvider';
import { pickBoardHint } from '@/features/rooms/board/hint';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
import { useCanHover } from '@/shared/hooks/use-can-hover';

/**
 * 반상 바로 아래 한 줄 안내. 안내가 있든 없든 높이가 같아야 반상이 움직이지 않는다.
 * 좁은 화면에서는 문구가 길어 두 줄까지 쓴다.
 */
export function BoardHint() {
  const { room, canPlay, isOwner, isOffline } = useRoomState();
  const { totalMoves, viewIndex } = useBoard();
  const variation = useVariation();
  const canHover = useCanHover();

  const hint = pickBoardHint({
    canPlay,
    editMode: room.editMode,
    branching: variation.isActive,
    totalMoves,
    viewIndex,
    isOwner,
    locked: room.locked,
    isOffline,
    canHover,
  });

  return (
    <p className='line-clamp-2 h-8 w-full max-w-2xl text-center text-xs leading-4 text-muted-foreground md:line-clamp-1 md:h-5'>
      {hint}
    </p>
  );
}
