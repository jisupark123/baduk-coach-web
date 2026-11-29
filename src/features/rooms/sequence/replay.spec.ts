import { Board, Move, SequenceHistory, Stone } from '@dodagames/go';
import { describe, expect, it } from 'vitest';

import type { BoardOp } from '@/features/rooms/board/op-types';
import { actorsUpTo, coordKey, replayLine } from '@/features/rooms/sequence/replay';

const play = (seq: number, y: number, x: number, stone: 'BLACK' | 'WHITE', actorId = 'u1'): BoardOp => ({
  seq,
  actorId,
  kind: 'play',
  payload: { y, x, stone },
});

/** 원 국면 — 앞쪽 이력이 [초기 반상] 하나이고 흑이 먼저 둔다 */
const replayMain = (size: number, ops: readonly BoardOp[]) => replayLine([new Board(size)], Stone.BLACK, ops);

/** 원본 수순 — 흑 (3,3) · 백 (15,15) · 흑 (3,15) */
const baseHistory = (): SequenceHistory =>
  replayMain(19, [play(1, 3, 3, 'BLACK'), play(2, 15, 15, 'WHITE'), play(3, 3, 15, 'BLACK')]).history;

/** 분기 국면 — 원본 `branchIndex` 지점까지의 반상 위에서 갈라진다 */
const replayBranch = (base: SequenceHistory, branchIndex: number, startTurn: 'BLACK' | 'WHITE', ops: BoardOp[]) =>
  replayLine(base.boards.slice(0, branchIndex + 1), startTurn, ops);

describe('replayLine · 원 국면', () => {
  it('op 순서대로 돌을 놓는다', () => {
    const { history, rejected } = replayMain(9, [play(1, 3, 3, 'BLACK'), play(2, 5, 5, 'WHITE')]);

    expect(rejected).toEqual([]);
    expect(history.moves).toHaveLength(2);
    expect(history.boards).toHaveLength(3);
    expect(history.lastBoard.get({ y: 3, x: 3 })).toBe(Stone.BLACK);
    expect(history.lastBoard.get({ y: 5, x: 5 })).toBe(Stone.WHITE);
  });

  it('따냄을 반영한다', () => {
    // 흑이 (0,0) 백 한 점을 (0,1) · (1,0) 으로 감싸 따낸다
    const { history } = replayMain(9, [play(1, 0, 1, 'BLACK'), play(2, 0, 0, 'WHITE'), play(3, 1, 0, 'BLACK')]);

    expect(history.lastBoard.get({ y: 0, x: 0 })).toBe(Stone.EMPTY);
    expect(history.lastBoard.get({ y: 0, x: 1 })).toBe(Stone.BLACK);
  });

  it('패 되따냄은 규칙 위반이라 버리고 계속 진행한다', () => {
    //   + x o +        흑 (1,1) · 백 (1,2) 로 패 모양을 만든 뒤
    //   x . x o        백이 바로 되따내면 패 규칙에 걸린다
    const ops = [
      play(1, 0, 1, 'BLACK'),
      play(2, 0, 2, 'WHITE'),
      play(3, 1, 0, 'BLACK'),
      play(4, 1, 3, 'WHITE'),
      play(5, 2, 1, 'BLACK'),
      play(6, 2, 2, 'WHITE'),
      play(7, 1, 2, 'BLACK'), // 백 (1,1) 을 따냄 … 이 시점엔 (1,1) 이 비어 있어야 한다
    ];

    const seeded = replayMain(9, [...ops.slice(0, 6), play(7, 1, 1, 'WHITE'), play(8, 1, 2, 'BLACK')]);

    expect(seeded.rejected).toEqual([]);
    expect(seeded.history.lastBoard.get({ y: 1, x: 1 })).toBe(Stone.EMPTY);

    // 백이 곧바로 되따내려 하면(패) 거부된다
    const withKo = replayMain(9, [
      ...ops.slice(0, 6),
      play(7, 1, 1, 'WHITE'),
      play(8, 1, 2, 'BLACK'),
      play(9, 1, 1, 'WHITE'),
    ]);

    expect(withKo.rejected).toEqual([9]);
  });

  it('자살수는 버린다', () => {
    // 백이 스스로 활로 없는 자리에 놓는다
    const { rejected } = replayMain(9, [
      play(1, 0, 1, 'BLACK'),
      play(2, 8, 8, 'WHITE'),
      play(3, 1, 0, 'BLACK'),
      play(4, 0, 0, 'WHITE'), // 활로 0 → 자살수
    ]);

    expect(rejected).toEqual([4]);
  });

  it('이미 돌이 있는 자리는 버린다', () => {
    const { rejected, history } = replayMain(9, [play(1, 3, 3, 'BLACK'), play(2, 3, 3, 'WHITE')]);

    expect(rejected).toEqual([2]);
    expect(history.moves).toHaveLength(1);
  });

  it('패스는 반상을 그대로 두고 수순에만 남는다', () => {
    const { history } = replayMain(9, [
      play(1, 3, 3, 'BLACK'),
      { seq: 2, actorId: 'u1', kind: 'pass', payload: { stone: 'WHITE' } },
    ]);

    expect(history.moves).toHaveLength(2);
    expect(history.moves[1] && Move.isPass(history.moves[1])).toBe(true);
    expect(history.boards[1]?.equals(history.boards[2])).toBe(true);
  });
});

describe('replayLine · 분기 국면', () => {
  it('분기 기준점의 반상 위에 분기 수순을 얹는다', () => {
    const base = baseHistory();
    // 2수까지 본 상태에서 분기 — 3수째 흑 (3,15) 은 반상에 없어야 한다
    const result = replayBranch(base, 2, 'BLACK', [play(1, 9, 9, 'BLACK')]);

    const board = result.history.lastBoard;

    expect(board.get({ y: 3, x: 3 })).toBe(Stone.BLACK);
    expect(board.get({ y: 15, x: 15 })).toBe(Stone.WHITE);
    expect(board.get({ y: 3, x: 15 })).toBe(Stone.EMPTY);
    expect(board.get({ y: 9, x: 9 })).toBe(Stone.BLACK);
  });

  it('이 수순 구간만 반환한다 — 번호가 1부터 매겨지도록', () => {
    const base = baseHistory();
    const result = replayBranch(base, 3, 'WHITE', [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')]);

    expect(result.history.moves).toHaveLength(2);
    expect(result.history.moves[0]?.y).toBe(9);
    expect(result.history.boards).toHaveLength(3);
  });

  it('시작 차례는 넘겨준 값 그대로 담긴다', () => {
    const base = baseHistory();

    expect(replayBranch(base, 3, 'WHITE', []).startTurn).toBe(Stone.WHITE);
    expect(replayBranch(base, 2, 'BLACK', []).startTurn).toBe(Stone.BLACK);
  });

  it('검증용 반상 이력에는 앞쪽 구간이 붙는다 — 패 판정에 필요하다', () => {
    const base = baseHistory();
    const result = replayBranch(base, 3, 'WHITE', [play(1, 9, 9, 'WHITE')]);

    // 원본 4개(초기 + 3수) + 분기 1수
    expect(result.boardHistory).toHaveLength(5);
    expect(result.priorLength).toBe(4);
  });

  it('규칙 위반 op 은 건너뛰고 계속 진행한다', () => {
    const base = baseHistory();
    // (3,3) 은 원본 흑돌이 이미 차지한 자리다
    const result = replayBranch(base, 3, 'WHITE', [play(1, 3, 3, 'WHITE'), play(2, 9, 9, 'WHITE')]);

    expect(result.rejected).toEqual([1]);
    expect(result.history.moves).toHaveLength(1);
    expect(result.history.lastBoard.get({ y: 9, x: 9 })).toBe(Stone.WHITE);
  });

  it('반영된 착수의 착수자를 수순 순서대로 모은다', () => {
    const base = baseHistory();
    // (3,3) 은 원본 흑돌 자리라 버려진다 — 버려진 op 은 착수자 목록에도 없어야 한다
    const result = replayBranch(base, 3, 'WHITE', [
      play(1, 3, 3, 'WHITE', 'mallory'),
      play(2, 9, 9, 'WHITE', 'alice'),
      play(3, 9, 10, 'BLACK', 'bob'),
    ]);

    expect(result.moveActors).toEqual(['alice', 'bob']);
  });

  it('따내고 다시 놓인 자리는 나중에 둔 사람이 임자다', () => {
    // 빈 판에서 분기 — 백 (0,0) 을 흑이 따낸 뒤, 백이 흑 (0,1) 을 되따내며 (0,0) 을 되찾는다
    const result = replayMain(9, [
      play(1, 0, 1, 'BLACK', 'alice'),
      play(2, 0, 0, 'WHITE', 'bob'),
      play(3, 1, 0, 'BLACK', 'alice'), // 백 (0,0) 따냄
      play(4, 0, 2, 'WHITE', 'bob'),
      play(5, 8, 8, 'BLACK', 'alice'),
      play(6, 1, 1, 'WHITE', 'bob'), // 흑 (0,1) 의 활로를 (0,0) 하나로 줄인다
      play(7, 7, 7, 'BLACK', 'alice'),
      play(8, 0, 0, 'WHITE', 'carol'), // 흑 (0,1) 을 따내며 착수 성립
    ]);

    const actors = actorsUpTo(result.history, result.moveActors, result.history.moves.length);

    expect(result.rejected).toEqual([]);
    expect(result.history.lastBoard.get({ y: 0, x: 0 })).toBe(Stone.WHITE);
    expect(result.history.lastBoard.get({ y: 0, x: 1 })).toBe(Stone.EMPTY);
    expect(actors.get(coordKey(0, 0))).toBe('carol');
  });

  it('분기 기준점이 원본 길이를 넘어가도 마지막 반상으로 떨어진다', () => {
    const base = baseHistory();
    const result = replayBranch(base, 99, 'WHITE', []);

    expect(result.history.lastBoard.get({ y: 3, x: 15 })).toBe(Stone.BLACK);
  });
});

describe('actorsUpTo', () => {
  const base = baseHistory();
  const replayed = replayBranch(base, 3, 'WHITE', [
    play(1, 9, 9, 'WHITE', 'alice'),
    play(2, 9, 10, 'BLACK', 'bob'),
    play(3, 9, 11, 'WHITE', 'carol'),
  ]);

  it('되감으면 그 뒤의 링도 함께 사라진다', () => {
    const { history, moveActors } = replayed;

    expect(actorsUpTo(history, moveActors, 3).size).toBe(3);
    expect(actorsUpTo(history, moveActors, 1)).toEqual(new Map([[coordKey(9, 9), 'alice']]));
    expect(actorsUpTo(history, moveActors, 0).size).toBe(0);
  });

  it('범위를 넘겨도 있는 만큼만 준다', () => {
    expect(actorsUpTo(replayed.history, replayed.moveActors, 99).size).toBe(3);
  });

  it('패스는 좌표가 없으므로 건너뛴다', () => {
    const withPass = replayBranch(base, 3, 'WHITE', [
      { seq: 1, actorId: 'alice', kind: 'pass', payload: { stone: 'WHITE' } },
      play(2, 9, 9, 'BLACK', 'bob'),
    ]);

    expect(actorsUpTo(withPass.history, withPass.moveActors, 2)).toEqual(new Map([[coordKey(9, 9), 'bob']]));
  });
});
