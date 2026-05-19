import type { StoneColor } from '@dodagames/go';
import {
  Board,
  CanvasBoard,
  Coordinate,
  Move,
  SequenceHistory,
  classicStoneStyleConfig,
  oppositeStoneColor,
  woodBoardStyleConfig,
} from '@dodagames/go';

import { RemoteCursors } from '@/features/review/components/RemoteCursors';
import { useMousePresence } from '@/features/review/hooks/useMousePresence';

interface BoardAreaProps {
  board: Board;
  currentMove: Move | null;
  currentTurn: StoneColor;
  activeVariation: SequenceHistory | null;
  isVariationMode: boolean;
  onSelect: (coord: Coordinate) => SequenceHistory | null;
  onAltSelect: () => SequenceHistory;
}

export default function BoardArea({
  board,
  currentMove,
  currentTurn,
  activeVariation,
  isVariationMode,
  onSelect,
  onAltSelect,
}: BoardAreaProps) {
  const { containerRef, cursors, handlePointerMove, handlePointerLeave } = useMousePresence();

  return (
    <div
      ref={containerRef}
      className='relative aspect-square w-full max-w-[700px]'
      onPointerLeave={handlePointerLeave}
      onPointerMove={handlePointerMove}
    >
      <CanvasBoard
        board={board}
        {...(currentMove !== null && { currentMove })}
        {...(activeVariation && { sequenceHistory: activeVariation })}
        boardStyleConfig={woodBoardStyleConfig}
        stoneStyleConfig={classicStoneStyleConfig}
        hoverPreview={currentTurn}
        onSelect={onSelect}
        onAltSelect={onAltSelect}
      />
      <RemoteCursors cursors={cursors} />
    </div>
  );
}
