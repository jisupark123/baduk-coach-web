import { Board, SequenceHistory, Stone } from '@dodagames/go';
import { describe, expect, it } from 'vitest';

import type { BoardOp } from '@/features/rooms/board/op-types';
import { replay } from '@/features/rooms/board/ops';
import { actorsUpTo, coordKey, replayVariation } from '@/features/rooms/variation/replay';

const play = (seq: number, y: number, x: number, stone: 'BLACK' | 'WHITE', actorId = 'u1'): BoardOp => ({
  seq,
  actorId,
  kind: 'play',
  payload: { y, x, stone },
});

/** 원본 수순 — 흑 (3,3) · 백 (15,15) · 흑 (3,15) */
const baseHistory = (): SequenceHistory =>
  replay(new Board(19), [play(1, 3, 3, 'BLACK'), play(2, 15, 15, 'WHITE'), play(3, 3, 15, 'BLACK')]).history;

describe('replayVariation', () => {
  it('분기 기준점의 반상 위에 분기 수순을 얹는다', () => {
    const base = baseHistory();
    // 2수까지 본 상태에서 분기 — 3수째 흑 (3,15) 은 반상에 없어야 한다
    const result = replayVariation(base, 2, [play(1, 9, 9, 'BLACK')]);

    const board = result.variation.lastBoard;

    expect(board.get({ y: 3, x: 3 })).toBe(Stone.BLACK);
    expect(board.get({ y: 15, x: 15 })).toBe(Stone.WHITE);
    expect(board.get({ y: 3, x: 15 })).toBe(Stone.EMPTY);
    expect(board.get({ y: 9, x: 9 })).toBe(Stone.BLACK);
  });

  it('분기 수순만 반환한다 — 번호가 1부터 매겨지도록', () => {
    const base = baseHistory();
    const result = replayVariation(base, 3, [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')]);

    expect(result.variation.moves).toHaveLength(2);
    expect(result.variation.moves[0]?.y).toBe(9);
    expect(result.variation.boards).toHaveLength(3);
  });

  it('분기 시작 차례는 원본 분기점의 차례를 잇는다', () => {
    const base = baseHistory();

    // 3수(흑)까지 뒀으니 다음은 백
    expect(replayVariation(base, 3, []).branchTurn).toBe(Stone.WHITE);
    // 2수(백)까지만 본 시점에서 갈라지면 다음은 흑
    expect(replayVariation(base, 2, []).branchTurn).toBe(Stone.BLACK);
  });

  it('검증용 반상 이력에는 원본 구간이 앞에 붙는다 — 패 판정에 필요하다', () => {
    const base = baseHistory();
    const result = replayVariation(base, 3, [play(1, 9, 9, 'WHITE')]);

    // 원본 4개(초기 + 3수) + 분기 1수
    expect(result.boardHistory).toHaveLength(5);
    expect(result.priorLength).toBe(4);
  });

  it('규칙 위반 분기 op 은 건너뛰고 계속 진행한다', () => {
    const base = baseHistory();
    // (3,3) 은 원본 흑돌이 이미 차지한 자리다
    const result = replayVariation(base, 3, [play(1, 3, 3, 'WHITE'), play(2, 9, 9, 'WHITE')]);

    expect(result.rejected).toEqual([1]);
    expect(result.variation.moves).toHaveLength(1);
    expect(result.variation.lastBoard.get({ y: 9, x: 9 })).toBe(Stone.WHITE);
  });

  it('반영된 분기 착수의 착수자를 수순 순서대로 모은다', () => {
    const base = baseHistory();
    // (3,3) 은 원본 흑돌 자리라 버려진다 — 버려진 op 은 착수자 목록에도 없어야 한다
    const result = replayVariation(base, 3, [
      play(1, 3, 3, 'WHITE', 'mallory'),
      play(2, 9, 9, 'WHITE', 'alice'),
      play(3, 9, 10, 'BLACK', 'bob'),
    ]);

    expect(result.moveActors).toEqual(['alice', 'bob']);
  });

  it('따내고 다시 놓인 자리는 나중에 둔 사람이 임자다', () => {
    // 빈 판에서 분기 — 백 (0,0) 을 흑이 따낸 뒤, 백이 흑 (0,1) 을 되따내며 (0,0) 을 되찾는다
    const base = SequenceHistory.fromInitialBoard(new Board(9));
    const result = replayVariation(base, 0, [
      play(1, 0, 1, 'BLACK', 'alice'),
      play(2, 0, 0, 'WHITE', 'bob'),
      play(3, 1, 0, 'BLACK', 'alice'), // 백 (0,0) 따냄
      play(4, 0, 2, 'WHITE', 'bob'),
      play(5, 8, 8, 'BLACK', 'alice'),
      play(6, 1, 1, 'WHITE', 'bob'), // 흑 (0,1) 의 활로를 (0,0) 하나로 줄인다
      play(7, 7, 7, 'BLACK', 'alice'),
      play(8, 0, 0, 'WHITE', 'carol'), // 흑 (0,1) 을 따내며 착수 성립
    ]);

    const actors = actorsUpTo(result.variation, result.moveActors, result.variation.moves.length);

    expect(result.rejected).toEqual([]);
    expect(result.variation.lastBoard.get({ y: 0, x: 0 })).toBe(Stone.WHITE);
    expect(result.variation.lastBoard.get({ y: 0, x: 1 })).toBe(Stone.EMPTY);
    expect(actors.get(coordKey(0, 0))).toBe('carol');
  });

  it('분기 기준점이 원본 길이를 넘어가도 마지막 반상으로 떨어진다', () => {
    const base = baseHistory();
    const result = replayVariation(base, 99, []);

    expect(result.variation.lastBoard.get({ y: 3, x: 15 })).toBe(Stone.BLACK);
  });
});

describe('actorsUpTo', () => {
  const base = baseHistory();
  const replayed = replayVariation(base, 3, [
    play(1, 9, 9, 'WHITE', 'alice'),
    play(2, 9, 10, 'BLACK', 'bob'),
    play(3, 9, 11, 'WHITE', 'carol'),
  ]);

  it('되감으면 그 뒤의 링도 함께 사라진다', () => {
    const { variation, moveActors } = replayed;

    expect(actorsUpTo(variation, moveActors, 3).size).toBe(3);
    expect(actorsUpTo(variation, moveActors, 1)).toEqual(new Map([[coordKey(9, 9), 'alice']]));
    expect(actorsUpTo(variation, moveActors, 0).size).toBe(0);
  });

  it('범위를 넘겨도 있는 만큼만 준다', () => {
    expect(actorsUpTo(replayed.variation, replayed.moveActors, 99).size).toBe(3);
  });

  it('패스는 좌표가 없으므로 건너뛴다', () => {
    const withPass = replayVariation(base, 3, [
      { seq: 1, actorId: 'alice', kind: 'pass', payload: { stone: 'WHITE' } },
      play(2, 9, 9, 'BLACK', 'bob'),
    ]);

    expect(actorsUpTo(withPass.variation, withPass.moveActors, 2)).toEqual(new Map([[coordKey(9, 9), 'bob']]));
  });
});
