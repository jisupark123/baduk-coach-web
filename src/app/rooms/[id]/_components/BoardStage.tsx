'use client';

import { useRef, useState } from 'react';
import { CanvasBoard, classicStoneStyleConfig, woodBoardStyleConfig } from '@dodagames/go';
import { FileText, Pencil } from 'lucide-react';

import { CursorOverlay } from '@/app/rooms/[id]/_components/CursorOverlay';
import { useBoard } from '@/features/rooms/board/BoardProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useCursorBroadcast } from '@/features/rooms/realtime/useRoomCursors';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { useSgfUpload } from '@/features/rooms/upload/SgfUploadProvider';
import { cn } from '@/shared/utils/css';

/**
 * 반상. 커서 좌표계의 기준이자 SGF 드롭 영역이다.
 *
 * 클릭 한 번의 의미가 착수 토글에 따라 달라지므로(넘기기 ↔ 착수), 토글이 켜져 있는 동안에는
 * 판 테두리로 그 상태를 드러낸다. 모르고 누르면 뒤 수순이 잘린다.
 */
export function BoardStage({ members }: { members: RoomMemberWithProfile[] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const { handlePointerMove, handlePointerLeave } = useCursorBroadcast(stageRef);
  const { board, currentMove, visibleHistory, currentTurn, handleSelect, handleAltSelect } = useBoard();
  const { room, canPlay } = useRoomState();
  const { canUpload, handleFile } = useSgfUpload();

  // dragenter/dragleave 가 자식 요소마다 발생하므로 깊이를 세어야 깜빡이지 않는다
  const dragDepth = useRef(0);
  const [isDragOver, setDragOver] = useState(false);

  const editing = room.editMode && canPlay;

  return (
    <div
      ref={stageRef}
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
        'relative aspect-square w-full max-w-2xl rounded-lg ring-offset-4 ring-offset-background transition-shadow',
        editing && 'ring-2 ring-sky-500',
      )}
    >
      <CanvasBoard
        board={board}
        {...(currentMove && { currentMove })}
        showCurrentMoveMarker
        sequenceHistory={visibleHistory}
        boardStyleConfig={woodBoardStyleConfig}
        stoneStyleConfig={classicStoneStyleConfig}
        // 착수 토글이 꺼져 있으면 클릭은 수순 넘기기다. 돌 미리보기를 띄우면 거짓말이 된다
        hoverPreview={editing ? currentTurn : null}
        disabled={!canPlay}
        onSelect={handleSelect}
        onAltSelect={handleAltSelect}
      />

      <CursorOverlay members={members} />

      {editing && (
        <span className='pointer-events-none absolute -top-3 left-3 flex items-center gap-1 rounded bg-sky-500 px-2 py-0.5 text-xs font-medium text-white'>
          <Pencil className='size-3' />
          착수 중
        </span>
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
