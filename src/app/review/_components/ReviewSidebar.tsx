import {
  Brain,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Crown,
  Hand,
  Lock,
  MoreHorizontal,
  Share,
} from 'lucide-react';

import { ProfileStack } from '@/app/review/_components/ProfileStack';
import { Button } from '@/shared/components/ui/button';
import { Sidebar, SidebarContent } from '@/shared/components/ui/sidebar';

interface ReviewSidebarProps {
  currentMoveIndex: number;
  totalMoves: number;
  isVariationMode: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUndoMulti: () => void;
  onRedoMulti: () => void;
  onUndoAll: () => void;
  onRedoAll: () => void;
  onEnterVariation: () => void;
  onExitVariation: () => void;
}

export function ReviewSidebar({
  currentMoveIndex,
  totalMoves,
  isVariationMode,
  onUndo,
  onRedo,
  onUndoMulti,
  onRedoMulti,
  onUndoAll,
  onRedoAll,
  onEnterVariation,
  onExitVariation,
}: ReviewSidebarProps) {
  return (
    <Sidebar side='right' className='w-80 min-w-80 border-l border-neutral-700 bg-[#252525] text-[#e7e5e5]'>
      <SidebarContent className='gap-0 bg-[#252525]'>
        {/* Participants Row */}
        <div className='flex h-16 items-center border-b border-neutral-700 px-4'>
          <ProfileStack />
        </div>

        {/* Players Section */}
        <div className='flex flex-col gap-3 border-b border-neutral-700 p-4'>
          <div className='text-xs font-normal tracking-tight text-neutral-400 uppercase'>대국자</div>
          <div className='flex items-center justify-between rounded-[10px] bg-[#2D2D2D] p-3'>
            <div className='flex items-center gap-2'>
              <div className='flex h-8 w-8 items-center justify-center rounded-full bg-black text-xs font-bold text-white'>
                3
              </div>
              <span className='text-sm font-medium text-white'>이세돌</span>
            </div>
            <div className='text-xs font-bold text-neutral-400'>VS</div>
            <div className='flex items-center gap-2'>
              <span className='text-sm font-medium text-white'>AlphaGo</span>
              <div className='flex h-8 w-8 items-center justify-center rounded-full bg-white text-xs font-bold text-black'>
                5
              </div>
            </div>
          </div>
        </div>

        {/* Board Tools Section */}
        <div className='flex flex-col gap-3 border-b border-neutral-700 p-4'>
          <div className='text-xs font-normal tracking-tight text-neutral-400 uppercase'>바둑판 도구</div>
          <div className='flex gap-2'>
            <Button
              size='sm'
              onClick={isVariationMode ? onExitVariation : onEnterVariation}
              className={`h-8 flex-1 rounded-[10px] text-neutral-200 ${isVariationMode ? 'bg-sky-600 hover:bg-sky-700' : 'bg-[#2D2D2D] hover:bg-[#3D3D3D]'}`}
            >
              <Hand className='h-4 w-4' />
              놓아보기
            </Button>
            <Button size='sm' className='h-8 flex-1 rounded-[10px] bg-[#2D2D2D] text-neutral-200 hover:bg-[#3D3D3D]'>
              <Brain className='h-4 w-4' />
              AI 분석
            </Button>
            <Button size='sm' className='h-8 flex-1 rounded-[10px] bg-[#2D2D2D] text-neutral-200 hover:bg-[#3D3D3D]'>
              <MoreHorizontal className='h-4 w-4' />
              더보기
            </Button>
          </div>
        </div>

        {/* Move Navigation Section */}
        <div className='flex flex-col gap-3 border-b border-neutral-700 p-4'>
          <div className='text-xs font-normal tracking-tight text-neutral-400 uppercase'>수순 이동</div>
          <div className='flex flex-col gap-6 rounded-[10px] bg-[#2D2D2D] p-3'>
            <div className='flex items-center justify-center gap-2'>
              <span className='text-lg font-medium text-white'>{currentMoveIndex}</span>
              <span className='text-base font-normal text-neutral-400'>/</span>
              <span className='text-lg font-normal text-neutral-400'>{totalMoves}</span>
            </div>
            <div className='relative flex flex-col justify-center px-1'>
              <div className='h-1 w-full rounded-[10px] bg-[#1E1E1E]' />
              {totalMoves > 0 && (
                <>
                  <div
                    className='absolute left-1 h-1 rounded-[10px] bg-linear-to-r from-sky-500 via-sky-500 to-sky-600'
                    style={{ width: `${(currentMoveIndex / totalMoves) * 100}%` }}
                  />
                  <div
                    className='absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-white bg-sky-500 shadow-sm'
                    style={{ left: `calc(${(currentMoveIndex / totalMoves) * 100}% + 4px)` }}
                  />
                </>
              )}
            </div>
          </div>
          <div className='grid grid-cols-6 gap-2'>
            {[
              { icon: ChevronFirst, onClick: onUndoAll },
              { icon: ChevronsLeft, onClick: onUndoMulti },
              { icon: ChevronLeft, onClick: onUndo },
              { icon: ChevronRight, onClick: onRedo },
              { icon: ChevronsRight, onClick: onRedoMulti },
              { icon: ChevronLast, onClick: onRedoAll },
            ].map((btn, i) => (
              <Button
                key={i}
                size='sm'
                onClick={btn.onClick}
                className='h-8 w-full rounded-[10px] bg-[#2D2D2D] p-0 text-neutral-200 hover:bg-[#3D3D3D]'
              >
                <btn.icon className='size-4' />
              </Button>
            ))}
          </div>
        </div>

        {/* Room Management Section */}
        <div className='flex flex-col gap-3 border-b border-neutral-700 p-4'>
          <div className='flex items-center justify-between'>
            <div className='text-xs font-normal tracking-tight text-neutral-400 uppercase'>방 관리</div>
            <div className='flex h-6 items-center gap-1 rounded bg-amber-500 px-2'>
              <Crown className='h-3 w-3 text-white' />
              <span className='text-xs font-medium text-white'>방장</span>
            </div>
          </div>
          <Button className='h-9 w-full rounded-[10px] bg-[#2D2D2D] text-neutral-200 hover:bg-[#3D3D3D]'>
            <Share className='h-4 w-4' />
            SGF 업로드
          </Button>
          <Button className='h-9 w-full rounded-[10px] bg-[#2D2D2D] text-neutral-200 hover:bg-[#3D3D3D]'>
            <Lock className='h-4 w-4' />
            제어권 잠금
          </Button>
        </div>
      </SidebarContent>
    </Sidebar>
  );
}
