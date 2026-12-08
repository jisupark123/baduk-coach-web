'use client';

import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';

import { useBoard } from '@/features/rooms/board/BoardProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/** ⏪ ⏩ 가 한 번에 건너뛰는 수 */
const JUMP_STEP = 10;

/**
 * 수순 이동 — 재생 위치는 방 전원이 공유하므로 여기서 누르면 모두의 화면이 같이 움직인다.
 * 진행 바를 클릭하면 그 지점으로 바로 이동한다.
 *
 * 참고도가 열려 있는 동안에는 **분기 수순**을 움직인다. 원본 재생 위치는 그때 잠긴다 —
 * 그 값이 곧 분기 기준점이라 옮기면 분기가 딛고 선 반상이 통째로 어긋난다.
 */
export function SequenceControls() {
  const board = useBoard();
  const variation = useVariation();
  const { canPlay } = useRoomState();

  const branching = variation.isActive;
  const { viewIndex, totalMoves, moveTo } = branching ? variation : board;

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
      <div className='text-xs tracking-tight text-muted-foreground uppercase'>
        {branching ? '참고도 수순 이동' : '수순 이동'}
      </div>

      <div className='flex flex-col gap-6 rounded-xl bg-muted/50 p-3'>
        {/* 반상은 canvas 라 돌을 DOM 으로 읽을 수 없다 — e2e 는 이 "현재 / 전체" 표시로 착수·이동을 판정한다 */}
        <div data-testid='sequence-counter' className='flex items-center justify-center gap-2'>
          <span className={cn('text-lg font-medium text-foreground', branching && 'text-red-400')}>{viewIndex}</span>
          <span className='text-base text-muted-foreground'>/</span>
          <span className='text-lg text-muted-foreground'>{totalMoves}</span>
        </div>

        <input
          type='range'
          min={0}
          max={Math.max(totalMoves, 1)}
          value={viewIndex}
          disabled={!canPlay || totalMoves === 0}
          aria-label={branching ? '참고도 재생 위치' : '재생 위치'}
          onChange={(event) => moveTo(Number(event.target.value))}
          className={cn(
            'h-1 w-full cursor-pointer appearance-none rounded-full bg-background disabled:cursor-not-allowed disabled:opacity-50',
            branching ? 'accent-red-500' : 'accent-sky-500',
          )}
          style={{
            background: `linear-gradient(to right, ${
              branching ? 'var(--color-red-500)' : 'var(--color-sky-500)'
            } ${progress}%, var(--color-background) ${progress}%)`,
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

      {branching && (
        <p className='text-xs text-muted-foreground'>
          참고도 수순을 움직입니다. 중간에서 두면 뒤 참고도 수순이 지워집니다.
        </p>
      )}
    </div>
  );
}
