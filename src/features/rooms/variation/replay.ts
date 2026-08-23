import { Board, Move, SequenceHistory, standardRuleProcessor, type StoneColor } from '@dodagames/go';

import type { BoardOp } from '@/features/rooms/board/op-types';
import { turnAt } from '@/features/rooms/board/ops';

/** 좌표 → 착수자 맵의 키. 반상 좌표를 문자열로 쓴다 (`'y,x'`) */
export const coordKey = (y: number, x: number) => `${y},${x}`;

export type VariationReplay = {
  /**
   * **분기 구간만** 담은 수순. CanvasBoard 에 그대로 넘기면 분기 첫 수가 1번이 된다.
   * 원본 구간을 붙이면 번호가 원본 수순부터 이어져 버린다.
   */
  variation: SequenceHistory;
  /** 분기 시작 시점에 둘 차례였던 색. 분기가 비어 있을 때의 차례다 */
  branchTurn: StoneColor;
  /**
   * 착수 검증에 넘길 반상 이력 — 원본 분기점까지 + 분기 구간 전체.
   * 패는 분기 이전 반상까지 거슬러 봐야 하므로 `variation` 만으로는 판정할 수 없다.
   */
  boardHistory: Board[];
  /**
   * `boardHistory` 앞쪽의 원본 구간 길이. 분기 n 수 시점까지의 이력을 잘라낼 때 쓴다
   * (`boardHistory.slice(0, priorLength + n)`).
   */
  priorLength: number;
  /**
   * 분기 착수 한 수마다의 착수자. `variation.moveHistory` 와 같은 순서·길이다.
   *
   * 좌표별 맵이 아니라 수순별 배열인 이유는 재생 위치 때문이다 — 뒤로 돌아가면
   * 그 뒤의 링도 함께 사라져야 하는데, 좌표 맵으로는 어디까지가 "지금까지"인지 알 수 없다.
   */
  moveActors: string[];
  /** 규칙 위반이라 버린 op 의 seq */
  rejected: number[];
};

/**
 * 분기 op 로그를 원본 수순 위에 펼친다.
 *
 * `branchIndex` 는 분기 기준점(= 진입 시점의 `rooms.view_index`)이다. 참고도가 살아 있는 동안
 * 원본 재생 위치가 잠기므로(`guard_room_columns`) 이 값은 세션 내내 고정이고, 그래서 별도 컬럼 없이
 * `view_index` 하나로 분기점을 특정할 수 있다.
 *
 * 규칙 위반 op 은 메인 수순(`replay`)과 같은 이유로 건너뛰고 계속 진행한다.
 */
export function replayVariation(base: SequenceHistory, branchIndex: number, ops: readonly BoardOp[]): VariationReplay {
  const priorBoards = base.boardHistory.slice(0, branchIndex + 1);
  const branchBoard = priorBoards[priorBoards.length - 1] ?? base.initialBoard;

  const boardHistory: Board[] = [...priorBoards];
  const variationBoards: Board[] = [branchBoard];
  const variationMoves: Move[] = [];
  const moveActors: string[] = [];
  const rejected: number[] = [];

  for (const op of ops) {
    const board = boardHistory[boardHistory.length - 1]!;

    if (op.kind === 'pass') {
      boardHistory.push(board);
      variationBoards.push(board);
      variationMoves.push(Move.pass(op.payload.stone));
      moveActors.push(op.actorId);
      continue;
    }

    const move = new Move(op.payload.y, op.payload.x, op.payload.stone);
    const next = standardRuleProcessor.validateMoveAndUpdate(board, move, boardHistory);

    if (!next) {
      rejected.push(op.seq);
      continue;
    }

    boardHistory.push(next);
    variationBoards.push(next);
    variationMoves.push(move);
    moveActors.push(op.actorId);
  }

  return {
    variation: SequenceHistory.fromHistory(variationBoards, variationMoves),
    branchTurn: turnAt(base, branchIndex),
    boardHistory,
    priorLength: priorBoards.length,
    moveActors,
    rejected,
  };
}

/**
 * `upTo` 수까지 두어진 분기 돌의 착수자. `coordKey` → actorId.
 *
 * 따내고 다시 놓인 자리는 나중에 둔 사람이 임자다 — 순서대로 덮어쓰면 저절로 그렇게 된다.
 * 실제로 반상에 남아 있는지(따내졌는지)는 `ActorRingLayer` 가 `board.get()` 으로 걸러 낸다.
 */
export function actorsUpTo(
  variation: SequenceHistory,
  moveActors: readonly string[],
  upTo: number,
): Map<string, string> {
  const moves = variation.moveHistory;
  const actors = new Map<string, string>();

  for (let index = 0; index < Math.min(upTo, moves.length); index += 1) {
    const move = moves[index]!;
    const actorId = moveActors[index];

    if (move.isPass || !actorId) continue;

    actors.set(coordKey(move.coordinate.y, move.coordinate.x), actorId);
  }

  return actors;
}
