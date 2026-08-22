import {
  Board,
  Move,
  SequenceHistory,
  Stone,
  oppositeStoneColor,
  standardRuleProcessor,
  type StoneColor,
} from '@dodagames/go';

import type { BoardOp } from '@/features/rooms/board/op-types';

/** 스냅샷 주기. 이 배수의 수가 놓일 때마다 반상을 캐시한다. */
export const SNAPSHOT_INTERVAL = 50;

export type ReplayResult = {
  /** 메인 수순 전체 */
  history: SequenceHistory;
  /** 규칙 위반이라 반영하지 못하고 버린 op 의 seq. 비어 있는 게 정상이다 */
  rejected: number[];
};

/**
 * op 로그를 반상 수순으로 펼친다. 모든 클라이언트가 같은 로그에서 같은 반상에 수렴하는 근거.
 *
 * 규칙 위반 op(착수금지·패·이미 돌이 있는 자리)은 **건너뛰고 계속 진행**한다.
 * 서버가 규칙을 검증하지 않으므로 언젠가 오염된 로그가 들어올 수 있는데,
 * 거기서 통째로 멈추면 방이 못 쓰게 된다. 대신 rejected 로 알린다.
 */
export function replay(initialBoard: Board, ops: readonly BoardOp[]): ReplayResult {
  const boardHistory: Board[] = [initialBoard];
  const moveHistory: Move[] = [];
  const rejected: number[] = [];

  for (const op of ops) {
    const board = boardHistory[boardHistory.length - 1]!;

    if (op.kind === 'pass') {
      // 패스는 반상을 바꾸지 않는다. 다만 차례는 넘어가야 하므로 수순에는 남긴다.
      boardHistory.push(board);
      moveHistory.push(Move.pass(op.payload.stone));
      continue;
    }

    const move = new Move(op.payload.y, op.payload.x, op.payload.stone);
    const next = standardRuleProcessor.validateMoveAndUpdate(board, move, boardHistory);

    if (!next) {
      rejected.push(op.seq);
      continue;
    }

    boardHistory.push(next);
    moveHistory.push(move);
  }

  return { history: SequenceHistory.fromHistory(boardHistory, moveHistory), rejected };
}

/**
 * `boardIndex` 시점에서 둘 차례인 색.
 * 초기 반상이 빈 판이 아닐 수도 있으므로(치석 · SGF) 직전 착수에서 뒤집어 구한다.
 */
export function turnAt(history: SequenceHistory, boardIndex: number): StoneColor {
  const previous = history.moveHistory[boardIndex - 1];

  return previous ? oppositeStoneColor(previous.stone) : Stone.BLACK;
}
