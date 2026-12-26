'use client';

import { useMemo } from 'react';

import { ReportBoard } from '@/features/reports/components/ReportBoard';
import type { ReportVariation } from '@/features/reports/content';
import { parseReportGame, playVariation } from '@/features/reports/game';

type SampleBoardProps = {
  sgf: string;
  moveNumber: number;
  /** 넘기면 실전 대신 참고도를 그린다 */
  variation?: ReportVariation;
  label: string;
};

/** 견본의 한 장면을 그린 판. 기보를 읽으므로 클라이언트에서만 불러온다 */
export function SampleBoard({ sgf, moveNumber, variation, label }: SampleBoardProps) {
  const history = useMemo(() => parseReportGame(sgf), [sgf]);
  const line = useMemo(() => history && variation && playVariation(history, variation), [history, variation]);

  if (!history) return <p className='text-stone-600'>기보를 읽지 못했어요.</p>;
  if (line) return <ReportBoard board={line.board} numbered={line.sequence} label={label} />;

  const shown = Math.min(moveNumber, history.lastIndex);

  return <ReportBoard board={history.boardAt(shown)} lastMove={history.moves[shown - 1] ?? null} label={label} />;
}
