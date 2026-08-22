'use client';

import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

import { useBoard } from '@/features/rooms/board/BoardProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { Button } from '@/shared/components/ui/button';

/** ⏪ ⏩ 가 한 번에 건너뛰는 수 */
const JUMP_STEP = 10;

/**
 * 수순 이동 — 재생 위치는 방 전원이 공유하므로 여기서 누르면 모두의 화면이 같이 움직인다.
 * 진행 바를 클릭하면 그 지점으로 바로 이동한다.
 */
export function SequenceControls() {
  const { viewIndex, totalMoves, moveTo } = useBoard();
  const { canPlay } = useRoomState();

  const progress = totalMoves === 0 ? 0 : (viewIndex / totalMoves) * 100;

  const controls = [
    { icon: ChevronFirst, label: '처음으로', to: 0 },
    { icon: ChevronsLeft, label: `${JUMP_STEP}수 뒤로`, to: Math.max(0, viewIndex - JUMP_STEP) },
    { icon: ChevronLeft, label: '한 수 뒤로', to: Math.max(0, viewIndex - 1) },
    { icon: ChevronRight, label: '한 수 앞으로', to: Math.min(totalMoves, viewIndex + 1) },
    { icon: ChevronsRight, label: `${JUMP_STEP}수 앞으로`, to: Math.min(totalMoves, viewIndex + JUMP_STEP) },
    { icon: ChevronLast, label: '마지막으로', to: totalMoves },
  ];

  return (
    <div className='flex flex-col gap-3 border-b border-border p-4'>
      <div className='text-xs tracking-tight text-muted-foreground uppercase'>수순 이동</div>

      <div className='flex flex-col gap-6 rounded-xl bg-muted/50 p-3'>
        <div className='flex items-center justify-center gap-2'>
          <span className='text-lg font-medium text-foreground'>{viewIndex}</span>
          <span className='text-base text-muted-foreground'>/</span>
          <span className='text-lg text-muted-foreground'>{totalMoves}</span>
        </div>

        <input
          type='range'
          min={0}
          max={Math.max(totalMoves, 1)}
          value={viewIndex}
          disabled={!canPlay || totalMoves === 0}
          aria-label='재생 위치'
          onChange={(event) => moveTo(Number(event.target.value))}
          className='h-1 w-full cursor-pointer appearance-none rounded-full bg-background accent-sky-500 disabled:cursor-not-allowed disabled:opacity-50'
          style={{
            background: `linear-gradient(to right, var(--color-sky-500) ${progress}%, var(--color-background) ${progress}%)`,
          }}
        />
      </div>

      <div className='grid grid-cols-6 gap-2'>
        {controls.map(({ icon: Icon, label, to }) => (
          <Button
            key={label}
            size='sm'
            variant='secondary'
            title={label}
            aria-label={label}
            disabled={!canPlay || to === viewIndex || totalMoves === 0}
            onClick={() => moveTo(to)}
            className='h-8 w-full rounded-xl p-0'
          >
            <Icon className='size-4' />
          </Button>
        ))}
      </div>
    </div>
  );
}
