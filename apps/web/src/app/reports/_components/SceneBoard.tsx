import type { SequenceHistory } from '@dodagames/go';

import { ReportBoard } from '@/features/reports/components/ReportBoard';
import { cropAround } from '@/features/reports/crop';

type SceneBoardProps = {
  /** 기보를 읽지 못했으면 null */
  history: SequenceHistory | null;
  moveNumber: number;
  /** 넘기면 마지막 수 둘레를 이 줄 수만큼 크게 보여 준다 */
  cropLines?: number;
  label: string;
};

/** 실전의 `moveNumber`수까지 둔 판 */
export function SceneBoard({ history, moveNumber, cropLines, label }: SceneBoardProps) {
  if (!history) return <p className='text-stone-600'>기보를 읽지 못했어요.</p>;

  const shown = Math.min(moveNumber, history.lastIndex);
  const board = history.boardAt(shown);
  const lastMove = history.moves[shown - 1] ?? null;
  // 한 수 쉼은 판 위의 자리가 없다
  const points = lastMove && board.isOnBoard(lastMove) ? [lastMove] : [];

  return (
    <ReportBoard
      board={board}
      lastMove={lastMove}
      crop={cropLines ? cropAround(points, board.dimension, cropLines) : null}
      label={label}
    />
  );
}
