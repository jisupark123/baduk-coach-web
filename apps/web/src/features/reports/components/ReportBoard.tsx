'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  type Board,
  CanvasBoard,
  type Coordinate,
  Move,
  type SequenceHistory,
  type StoneColor,
  woodBoardStyleConfig,
} from '@dodagames/go';

import { type BoardCrop, cropStyle } from '@/features/reports/crop';
import { SequenceNumberLayer } from '@/features/rooms/board/SequenceNumberLayer';
import { COOL_GRAY_STONE_STYLE } from '@/features/rooms/board/stoneStyle';

type ReportBoardProps = {
  board: Board;
  /** 표식을 달 마지막 수. 번호를 매기는 참고도에는 넘기지 않는다 */
  lastMove?: Move | null;
  /** 번호를 매길 수순 — 참고도에만 넘긴다. 첫 수가 1번이다 */
  numbered?: SequenceHistory;
  /** 판의 일부만 크게 보여 줄 때 넘긴다 */
  crop?: BoardCrop | null;
  /** 스크린 리더가 읽는 판 설명 */
  label: string;
  /** 넘기면 판을 눌러 둘 수 있다 */
  onSelect?: (coord: Coordinate) => void;
  /** 판을 오른쪽 클릭했을 때. `onSelect`와 함께 넘긴다 */
  onAltSelect?: () => void;
  hoverPreview?: StoneColor | null;
};

const ignoreSelect = () => {};

/** 리포트의 바둑판. 돌 모양은 복기실과 같다 */
export function ReportBoard({
  board,
  lastMove,
  numbered,
  crop,
  label,
  onSelect,
  onAltSelect,
  hoverPreview = null,
}: ReportBoardProps) {
  const [numberLayer] = useState(() => new SequenceNumberLayer(false));
  // customLayers 는 참조로 비교된다 — 매 렌더 새 배열을 넘기지 않는다
  const customLayers = useMemo(() => (numbered ? [numberLayer] : []), [numbered, numberLayer]);

  useEffect(() => {
    numberLayer.setSequence(numbered ?? null);
  }, [numberLayer, numbered]);

  return (
    <div role='img' aria-label={label} className='relative aspect-square w-full touch-manipulation overflow-hidden'>
      <div className='absolute aspect-square' style={crop ? cropStyle(crop, board.dimension) : { inset: 0 }}>
        <CanvasBoard
          board={board}
          {...(lastMove && !Move.isPass(lastMove) && { currentMove: lastMove })}
          showCurrentMoveMarker={!numbered}
          customLayers={customLayers}
          boardStyleConfig={woodBoardStyleConfig}
          stoneStyleConfig={COOL_GRAY_STONE_STYLE}
          hoverPreview={onSelect ? hoverPreview : null}
          disabled={!onSelect}
          onSelect={onSelect ?? ignoreSelect}
          {...(onAltSelect && { onAltSelect })}
        />
      </div>
    </div>
  );
}
