'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CanvasBoard, Move, woodBoardStyleConfig } from '@dodagames/go';
import { Eye, FileText, GitBranch } from 'lucide-react';

import { CursorOverlay } from '@/app/rooms/[id]/_components/CursorOverlay';
import { useBoardDisplay } from '@/features/rooms/board/BoardDisplayProvider';
import { useBoard } from '@/features/rooms/board/BoardProvider';
import { SequenceNumberLayer } from '@/features/rooms/board/SequenceNumberLayer';
import { COOL_GRAY_STONE_STYLE } from '@/features/rooms/board/stoneStyle';
import { coloredPointerCursor } from '@/features/rooms/realtime/cursor-icon';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useCursorBroadcast } from '@/features/rooms/realtime/useRoomCursors';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { useSgfUpload } from '@/features/rooms/upload/SgfUploadProvider';
import { ActorRingLayer } from '@/features/rooms/variation/ActorRingLayer';
import { useVariation } from '@/features/rooms/variation/VariationProvider';
import { useCanHover } from '@/shared/hooks/use-can-hover';
import { cn } from '@/shared/utils/css';

/**
 * 판 상태(놓아보기 · 보기 전용)별 테두리 · 배지 모양. 기본 착수 상태는 둘 다 없다.
 * 클래스는 완성된 리터럴로 둔다 — 문자열을 이어 붙이면 Tailwind 가 클래스를 찾지 못한다.
 */
const BOARD_MODE_STYLE = {
  branching: {
    testId: 'board-mode-variation',
    borderClassName: 'border-red-500',
    badgeClassName:
      'pointer-events-none absolute bottom-full left-0 flex h-5 items-center gap-1 rounded-t bg-red-500 px-2 text-xs font-medium text-white',
    icon: GitBranch,
    label: '놓아보기 중',
  },
  viewOnly: {
    testId: 'board-mode-view-only',
    borderClassName: 'border-zinc-500',
    badgeClassName:
      'pointer-events-none absolute bottom-full left-0 flex h-5 items-center gap-1 rounded-t bg-zinc-500 px-2 text-xs font-medium text-white',
    icon: Eye,
    label: '보기 전용',
  },
} as const;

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
  // 커서 좌표의 기준은 테두리 안쪽 판 영역이다. 바깥 상자(테두리 포함) 기준이면 판 크기가 다른 두 화면에서
  // 테두리 두께만큼의 비율 차이로 커서가 어긋난다 — 보내는 쪽 · 그리는 쪽(CursorOverlay) 모두 이 영역을 쓴다
  const boardAreaRef = useRef<HTMLDivElement>(null);
  const { handlePointerMove, handlePointerLeave } = useCursorBroadcast(boardAreaRef);
  const { board, currentMove, currentTurn, visibleHistory, handleSelect, handleAltSelect } = useBoard();
  const variation = useVariation();
  const display = useBoardDisplay();
  const { room, meId, canPlay } = useRoomState();
  const { canUpload, handleFile } = useSgfUpload();
  const canHover = useCanHover();

  // dragenter/dragleave 가 자식 요소마다 발생하므로 깊이를 세어야 깜빡이지 않는다
  const dragDepth = useRef(0);
  const [isDragOver, setDragOver] = useState(false);

  const branching = variation.isActive;

  // 레이어 인스턴스는 useState 로 보관한다. useMemo 는 캐시라 React 가 버릴 수 있다
  const [actorRingLayer] = useState(() => new ActorRingLayer());
  const [sequenceNumberLayer] = useState(() => new SequenceNumberLayer());

  // 표시 설정(내 화면 전용). 수순 표시는 원본 · 놓아보기에서 따로 기억한다
  const showNumbers = branching ? display.variationSequenceNumbers : display.mainSequenceNumbers;
  const showActorColors = branching && display.actorColors;

  // customLayers 는 참조 동등성으로 비교된다. 매 렌더 새 배열을 넘기면 detach/attach 가 반복된다
  const customLayers = useMemo(
    () => [...(showNumbers ? [sequenceNumberLayer] : []), ...(showActorColors ? [actorRingLayer] : [])],
    [showNumbers, showActorColors, sequenceNumberLayer, actorRingLayer],
  );

  useEffect(() => {
    actorRingLayer.setColors(variation.ringColors);
  }, [actorRingLayer, variation.ringColors]);

  // 원본은 첫 수부터, 놓아보기는 분기 첫 수부터 번호를 매긴다
  useEffect(() => {
    sequenceNumberLayer.setSequence(branching ? variation.visibleVariation : visibleHistory);
  }, [sequenceNumberLayer, branching, variation.visibleVariation, visibleHistory]);

  // 마지막 수 표식 — 놓아보기에서는 분기의 마지막 수에 단다. 반상이 통째로 분기로 바뀌므로 원본 수와 섞이지 않는다
  const variationLastMove = variation.visibleVariation.moves.at(-1);
  const shownCurrentMove = branching
    ? variationLastMove && !Move.isPass(variationLastMove)
      ? variationLastMove
      : null
    : currentMove;

  // 보기 전용 = 착수 토글(edit_mode)이 꺼진 상태. 참고도가 열리면 판 클릭은 토글과 무관하게 분기 착수다
  const viewOnly = !branching && !room.editMode;
  const editing = branching ? canPlay : room.editMode && canPlay;
  const modeStyle = branching ? BOARD_MODE_STYLE.branching : viewOnly ? BOARD_MODE_STYLE.viewOnly : null;

  // 내 커서도 다른 참가자에게 보이는 것과 같은 모양 · 색으로 그린다 (닉네임 레이블은 없다)
  const myColor = members.find((member) => member.userId === meId)?.color;
  const myCursor = useMemo(() => (myColor ? coloredPointerCursor(myColor) : undefined), [myColor]);

  const variationStepBack = () => {
    if (variation.viewIndex > 0) variation.moveTo(variation.viewIndex - 1);
  };

  const shownBoard = branching ? variation.board : board;
  const shownTurn = branching ? variation.currentTurn : currentTurn;

  return (
    <div
      // e2e 가 반상(canvas)을 찾는 손잡이 — e2e/support/board.ts
      data-testid='board-stage'
      style={myCursor ? { cursor: myCursor } : undefined}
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
        // 위쪽 mt-5 는 판 상태 배지 자리다. 배지가 판을 가리지 않게 판 바로 위에 두고, 배지가 없을 때도 비워 두어
        // 모드를 바꿔도 판이 움직이지 않는다
        'relative mt-5 aspect-square w-full touch-manipulation',
        // 판이 잘리지 않게 폭을 뷰포트 높이로도 제한한다. 빼는 값은 바깥 여백(p-2) + 배지 자리(mt-5) + 판 아래 안내 줄(BoardHint) 몫이다.
        // 모바일 세로(위 반상 · 아래 사이드바)에서는 사이드바 몫(12rem)을 더 남긴다 — 정사각형에 가까운
        // 화면에서 반상이 높이를 다 차지하면 수순 이동 등 사이드바가 통째로 밀려나 보이지 않는다
        'max-w-[calc(100svh-4.75rem)] md:max-w-[calc(100svh-4rem)] portrait:max-md:max-w-[calc(100svh-16.75rem)]',
      )}
    >
      {/* 판은 테두리 두께(2px)만큼 안쪽에 둔다 — 테두리가 캔버스와 겹치면 합성 레이어 간 픽셀 스냅이 어긋나
          아래 · 오른쪽 테두리 안쪽이 캔버스에 먹혀 위 · 왼쪽보다 가늘어 보인다. 테두리가 없을 때도 같은 자리에 두어
          모드를 바꿔도 판이 움직이지 않는다 */}
      <div ref={boardAreaRef} className='absolute inset-0.5'>
        <CanvasBoard
          board={shownBoard}
          {...(shownCurrentMove && { currentMove: shownCurrentMove })}
          showCurrentMoveMarker
          // 수순 번호는 설정이 켜졌을 때만 SequenceNumberLayer 가 그린다 (최근 수는 좌상단에 작게, 나머지는 돌 가운데).
          // 빌트인 번호(sequenceHistory)는 돌 가운데에 그려져 마지막 수 표식에 가리므로 넘기지 않는다
          customLayers={customLayers}
          boardStyleConfig={woodBoardStyleConfig}
          stoneStyleConfig={COOL_GRAY_STONE_STYLE}
          // 착수 토글이 꺼져 있으면 클릭은 수순 넘기기다. 돌 미리보기를 띄우면 거짓말이 된다.
          // 터치 기기는 탭 뒤 에뮬레이션된 mousemove 때문에 유령 돌이 남으므로 미리보기를 끈다
          hoverPreview={editing && canHover ? shownTurn : null}
          disabled={!canPlay}
          onSelect={branching ? variation.play : handleSelect}
          // 우클릭은 한 수 뒤로 — 참고도에서는 분기 수순을 되감는다 (원본 재생 위치는 분기 기준점이라 건드리지 않는다)
          onAltSelect={branching ? variationStepBack : handleAltSelect}
        />

        <CursorOverlay members={members} />
      </div>

      {modeStyle && (
        <>
          {/* 판 상태 테두리 — 판 모서리처럼 각지게, 판 바로 바깥을 두르고 위 레이어에 그려 판에 가려지지 않게 한다.
              참고도는 관람자에게도 알려야 한다 — 지금 보이는 반상이 공식 기보가 아니다 */}
          <div aria-hidden className={cn('pointer-events-none absolute inset-0 border-2', modeStyle.borderClassName)} />

          {/* 배지는 판을 가리지 않게 테두리 왼쪽 위 바깥(판 바로 위)에 탭처럼 붙인다 */}
          <span data-testid={modeStyle.testId} className={modeStyle.badgeClassName}>
            <modeStyle.icon className='size-3' />
            {modeStyle.label}
          </span>
        </>
      )}

      {isDragOver && (
        <div className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 border-2 border-dashed border-sky-500 bg-sky-950/80 text-center'>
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
