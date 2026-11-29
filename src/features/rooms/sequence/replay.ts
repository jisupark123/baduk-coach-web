import { Board, Move, Ruleset, SequenceHistory, playMove, type StoneColor } from '@dodagames/go';

import type { BoardOp } from '@/features/rooms/board/op-types';

/** 좌표 → 착수자 맵의 키. 반상 좌표를 문자열로 쓴다 (`'y,x'`) */
export const coordKey = (y: number, x: number) => `${y},${x}`;

export type LineReplay = {
  /**
   * **이 수순 구간만** 담은 수순. `boards[0]` 은 `prior` 의 마지막 반상이다.
   * CanvasBoard 에 그대로 넘기면 첫 수가 1번이 된다.
   * 앞쪽 구간(원본)을 붙이면 번호가 원본 수순부터 이어져 버린다.
   */
  history: SequenceHistory;
  /** 이 수순 시작 시점에 둘 차례였던 색. 수순이 비어 있을 때의 차례다 */
  startTurn: StoneColor;
  /**
   * 착수 검증에 넘길 반상 이력 — 앞쪽 구간(`prior`) + 이 수순 전체.
   * 패는 이 수순 이전 반상까지 거슬러 봐야 하므로 `history` 만으로는 판정할 수 없다.
   */
  boardHistory: Board[];
  /**
   * `boardHistory` 앞쪽의 `prior` 구간 길이. n 수 시점까지의 이력을 잘라낼 때 쓴다
   * (`boardHistory.slice(0, priorLength + n)`).
   */
  priorLength: number;
  /**
   * 착수 한 수마다의 착수자. `history.moves` 와 같은 순서·길이다.
   *
   * 좌표별 맵이 아니라 수순별 배열인 이유는 재생 위치 때문이다 — 뒤로 돌아가면
   * 그 뒤의 링도 함께 사라져야 하는데, 좌표 맵으로는 어디까지가 "지금까지"인지 알 수 없다.
   */
  moveActors: string[];
  /** 규칙 위반이라 반영하지 못하고 버린 op 의 seq. 비어 있는 게 정상이다 */
  rejected: number[];
};

/**
 * op 로그를 `prior` 반상 이력 위에 펼친다. 모든 클라이언트가 같은 로그에서 같은 반상에 수렴하는 근거.
 * 원 국면은 `prior` 가 [초기 반상] 하나이고, 분기 국면은 원본 분기점까지의 반상들이다.
 * `prior` 는 비어 있으면 안 된다 — 호출부가 보장한다.
 *
 * 규칙 위반 op(착수금지·패·이미 돌이 있는 자리)은 **건너뛰고 계속 진행**한다.
 * 서버가 규칙을 검증하지 않으므로 언젠가 오염된 로그가 들어올 수 있는데,
 * 거기서 통째로 멈추면 방이 못 쓰게 된다. 대신 rejected 로 알린다.
 */
export function replayLine(prior: readonly Board[], startTurn: StoneColor, ops: readonly BoardOp[]): LineReplay {
  const startBoard = prior[prior.length - 1]!;

  const boardHistory: Board[] = [...prior];
  const lineBoards: Board[] = [startBoard];
  const lineMoves: Move[] = [];
  const moveActors: string[] = [];
  const rejected: number[] = [];

  for (const op of ops) {
    const board = boardHistory[boardHistory.length - 1]!;

    if (op.kind === 'pass') {
      // 패스는 반상을 바꾸지 않는다. 다만 차례는 넘어가야 하므로 수순에는 남긴다.
      boardHistory.push(board);
      lineBoards.push(board);
      lineMoves.push(Move.pass(op.payload.stone));
      moveActors.push(op.actorId);
      continue;
    }

    const move = Move.at({ y: op.payload.y, x: op.payload.x }, op.payload.stone);
    const result = playMove(Ruleset.STANDARD, boardHistory, move);

    if (!result.ok) {
      rejected.push(op.seq);
      continue;
    }

    boardHistory.push(result.board);
    lineBoards.push(result.board);
    lineMoves.push(move);
    moveActors.push(op.actorId);
  }

  return {
    history: SequenceHistory.of(lineBoards, lineMoves),
    startTurn,
    boardHistory,
    priorLength: prior.length,
    moveActors,
    rejected,
  };
}

/**
 * `upTo` 수까지 두어진 돌의 착수자. `coordKey` → actorId.
 *
 * 따내고 다시 놓인 자리는 나중에 둔 사람이 임자다 — 순서대로 덮어쓰면 저절로 그렇게 된다.
 * 실제로 반상에 남아 있는지(따내졌는지)는 `ActorRingLayer` 가 `board.get()` 으로 걸러 낸다.
 */
export function actorsUpTo(history: SequenceHistory, moveActors: readonly string[], upTo: number): Map<string, string> {
  const { moves } = history;
  const actors = new Map<string, string>();

  for (let index = 0; index < Math.min(upTo, moves.length); index += 1) {
    const move = moves[index]!;
    const actorId = moveActors[index];

    if (Move.isPass(move) || !actorId) continue;

    actors.set(coordKey(move.y, move.x), actorId);
  }

  return actors;
}
