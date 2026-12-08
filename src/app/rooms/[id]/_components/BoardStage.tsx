'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasBoard, classicStoneStyleConfig, woodBoardStyleConfig } from '@dodagames/go';
import { Eye, FileText, GitBranch } from 'lucide-react';

import { CursorOverlay } from '@/app/rooms/[id]/_components/CursorOverlay';
import { useBoard } from '@/features/rooms/board/BoardProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useCursorBroadcast } from '@/features/rooms/realtime/useRoomCursors';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { useSgfUpload } from '@/features/rooms/upload/SgfUploadProvider';
import { ActorRingLayer } from '@/features/rooms/variation/ActorRingLayer';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
import { useCanHover } from '@/shared/hooks/use-can-hover';
import { cn } from '@/shared/utils/css';

const noop = () => {};

/**
 * 반상. 커서 좌표계의 기준이자 SGF 드롭 영역이다.
 *
 * 판은 기본이 착수다. 클릭 한 번의 의미가 달라지는 두 상태 — 보기 전용(넘기기) · 놓아보기(분기 착수) —
 * 는 판 테두리와 배지로 드러낸다. 사이드바를 접어도 지금 판이 어떤 상태인지 보여야 한다.
 *
 * 변화도 모드에서는 반상이 통째로 분기로 갈아 끼워진다 — 원본은 `BoardProvider` 에 그대로 있고
 * 여기서 보여 줄 쪽만 고른다.
 */
export function BoardStage({ members }: { members: RoomMemberWithProfile[] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const { handlePointerMove, handlePointerLeave } = useCursorBroadcast(stageRef);
  const { board, currentMove, currentTurn, handleSelect, handleAltSelect } = useBoard();
  const variation = useVariation();
  const { room, canPlay } = useRoomState();
  const { canUpload, handleFile } = useSgfUpload();
  const canHover = useCanHover();

  // dragenter/dragleave 가 자식 요소마다 발생하므로 깊이를 세어야 깜빡이지 않는다
  const dragDepth = useRef(0);
  const [isDragOver, setDragOver] = useState(false);

  const branching = variation.isActive;

  // 레이어 인스턴스는 useState 로 보관한다. useMemo 는 캐시라 React 가 버릴 수 있다
  const [actorRingLayer] = useState(() => new ActorRingLayer());

  // customLayers 는 참조 동등성으로 비교된다. 매 렌더 새 배열을 넘기면 detach/attach 가 반복된다
  const customLayers = useMemo(() => (branching ? [actorRingLayer] : []), [branching, actorRingLayer]);

  useEffect(() => {
    actorRingLayer.setColors(variation.ringColors);
  }, [actorRingLayer, variation.ringColors]);

  // 보기 전용 = 착수 토글(edit_mode)이 꺼진 상태. 참고도가 열리면 판 클릭은 토글과 무관하게 분기 착수다
  const viewOnly = !branching && !room.editMode;
  const editing = branching ? canPlay : room.editMode && canPlay;

  const shownBoard = branching ? variation.board : board;
  const shownTurn = branching ? variation.currentTurn : currentTurn;

  return (
    <div
      ref={stageRef}
      // e2e 가 반상(canvas)을 찾는 손잡이 — e2e/support/board.ts
      data-testid='board-stage'
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onDragEnter={(event) => {
        event.preventDefault();
        dragDepth.current += 1;
        if (canUpload) setDragOver(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepth.current -= 1;
        if (dragDepth.current <= 0) setDragOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        dragDepth.current = 0;
        setDragOver(false);

        const file = event.dataTransfer.files[0];

        if (file) handleFile(file);
      }}
      className={cn(
        'relative aspect-square w-full touch-manipulation rounded-lg transition-shadow',
        // 낮은 화면에서 판이 잘리지 않게 폭을 뷰포트 높이로도 제한한다 (max-w-2xl 과 같은 42rem 이 상한).
        // 모바일 세로(위 반상 · 아래 사이드바)에서는 사이드바 몫(12rem)을 더 남긴다 — 정사각형에 가까운
        // 화면에서 반상이 높이를 다 차지하면 수순 이동 등 사이드바가 통째로 밀려나 보이지 않는다
        'max-w-[min(42rem,calc(100svh-6rem))] portrait:max-md:max-w-[min(42rem,calc(100svh-18rem))]',
        // 참고도는 관람자에게도 알려야 한다 — 지금 보이는 반상이 공식 기보가 아니다
        branching && 'ring-2 ring-red-500',
        viewOnly && 'ring-2 ring-zinc-500',
      )}
    >
      <CanvasBoard
        board={shownBoard}
        // 참고도에서는 마지막 수 표식을 숨긴다. 공식 기보의 마지막 수와 섞이면 어느 쪽 수인지 알 수 없다
        {...(!branching && currentMove && { currentMove })}
        showCurrentMoveMarker={!branching}
        // 돌 중앙 번호는 놓아보기에서만 그린다. 공식 기보는 마지막 수 표식으로 충분하고, 번호가 돌을 가린다.
        // 분기 수순만 넘겨야 번호가 1부터 매겨진다
        {...(branching && { sequenceHistory: variation.visibleVariation })}
        customLayers={customLayers}
        boardStyleConfig={woodBoardStyleConfig}
        stoneStyleConfig={classicStoneStyleConfig}
        // 착수 토글이 꺼져 있으면 클릭은 수순 넘기기다. 돌 미리보기를 띄우면 거짓말이 된다.
        // 터치 기기는 탭 뒤 에뮬레이션된 mousemove 때문에 유령 돌이 남으므로 미리보기를 끈다
        hoverPreview={editing && canHover ? shownTurn : null}
        disabled={!canPlay}
        onSelect={branching ? variation.play : handleSelect}
        // 참고도에서 우클릭은 아무 동작도 하지 않는다. 되감기는 수순 컨트롤러로만 한다
        onAltSelect={branching ? noop : handleAltSelect}
      />

      <CursorOverlay members={members} />

      {branching ? (
        <span className='pointer-events-none absolute -top-3 left-3 flex items-center gap-1 rounded bg-red-500 px-2 py-0.5 text-xs font-medium text-white'>
          <GitBranch className='size-3' />
          놓아보기 중
        </span>
      ) : (
        viewOnly && (
          <span className='pointer-events-none absolute -top-3 left-3 flex items-center gap-1 rounded bg-zinc-500 px-2 py-0.5 text-xs font-medium text-white'>
            <Eye className='size-3' />
            보기 전용
          </span>
        )
      )}

      {isDragOver && (
        <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-sky-500 bg-sky-950/80 text-center'>
          <span className='flex size-20 items-center justify-center rounded-full bg-sky-500/20'>
            <FileText className='size-9 text-sky-500' />
          </span>
          <div className='flex flex-col gap-1'>
            <h2 className='text-xl font-bold'>SGF 파일을 놓아주세요</h2>
            <p className='text-sm text-muted-foreground'>파일을 놓으면 이 복기실의 기보로 설정됩니다</p>
          </div>
        </div>
      )}
    </div>
  );
}
