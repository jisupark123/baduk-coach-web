import {
  type Board,
  Move,
  playMove,
  Ruleset,
  SequenceHistory,
  standardRuleGameSgfFormatter,
  Stone,
  type StoneColor,
} from '@dodagames/go';

import type { ReportMove, ReportVariation } from '@/features/reports/content';

/** 저장된 SGF → 수순. 읽지 못하면 null */
export function parseReportGame(sgf: string): SequenceHistory | null {
  try {
    return standardRuleGameSgfFormatter.parse(sgf).history;
  } catch {
    return null;
  }
}

/** 올린 SGF 에서 수순 · 초기 배치만 남긴다. 리포트는 공개되므로 원본의 주석과 대국자 정보는 옮기지 않는다. 읽지 못하거나 둔 수가 없으면 null */
export function cleanSgf(source: string): string | null {
  try {
    const game = standardRuleGameSgfFormatter.parse(source);

    return game.history.moves.length > 0 ? standardRuleGameSgfFormatter.format(game) : null;
  } catch {
    return null;
  }
}

/** `index`수까지 둔 판에서 둘 차례 — 원본의 다음 수를 따르고, 마지막 판이면 마지막 수의 반대 색이다 */
function turnAt(history: SequenceHistory, index: number): StoneColor {
  const next = history.moves[index];

  if (next) return next.stone;

  return history.lastMove?.stone === Stone.BLACK ? Stone.WHITE : Stone.BLACK;
}

export type VariationLine = {
  /** 참고도의 마지막 판 */
  board: Board;
  /** 참고도 구간만 담은 수순 — 번호가 1부터 매겨진다 */
  sequence: SequenceHistory;
  turn: StoneColor;
  /** 원본부터 이어진 판 이력. 다음 수의 패 판정에 쓴다 */
  boards: Board[];
};

/** 참고도를 판 위에 펼친다. 둘 수 없는 수를 만나면 그 앞까지만 보여 준다 */
export function playVariation(history: SequenceHistory, { fromMove, moves }: ReportVariation): VariationLine {
  const from = Math.min(fromMove, history.lastIndex);
  const boards = history.boards.slice(0, from + 1);
  const played: Move[] = [];

  for (const { y, x, stone } of moves) {
    const move = Move.at({ y, x }, stone);
    const result = playMove(Ruleset.STANDARD, boards, move);

    if (!result.ok) break;

    boards.push(result.board);
    played.push(move);
  }

  const last = played.at(-1);

  return {
    board: boards.at(-1)!,
    sequence: SequenceHistory.of(boards.slice(from), played),
    turn: last ? (last.stone === Stone.BLACK ? Stone.WHITE : Stone.BLACK) : turnAt(history, from),
    boards,
  };
}

/** 참고도에 한 수를 더한다. 둘 수 없는 자리면 null */
export function nextVariationMove(line: VariationLine, { y, x }: { y: number; x: number }): ReportMove | null {
  const result = playMove(Ruleset.STANDARD, line.boards, Move.at({ y, x }, line.turn));

  return result.ok ? { y, x, stone: line.turn } : null;
}
