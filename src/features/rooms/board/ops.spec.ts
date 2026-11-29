import { Board, Move, Stone } from '@dodagames/go';
import { describe, expect, it } from 'vitest';

import { classifyArrival, parseBoardOp, type BoardOp } from '@/features/rooms/board/op-types';
import { replay, turnAt } from '@/features/rooms/board/ops';

const play = (seq: number, y: number, x: number, stone: 'BLACK' | 'WHITE'): BoardOp => ({
  seq,
  actorId: 'u1',
  kind: 'play',
  payload: { y, x, stone },
});

describe('replay', () => {
  it('op 순서대로 돌을 놓는다', () => {
    const { history, rejected } = replay(new Board(9), [play(1, 3, 3, 'BLACK'), play(2, 5, 5, 'WHITE')]);

    expect(rejected).toEqual([]);
    expect(history.moves).toHaveLength(2);
    expect(history.boards).toHaveLength(3);
    expect(history.lastBoard.get({ y: 3, x: 3 })).toBe(Stone.BLACK);
    expect(history.lastBoard.get({ y: 5, x: 5 })).toBe(Stone.WHITE);
  });

  it('따냄을 반영한다', () => {
    // 흑이 (0,0) 백 한 점을 (0,1) · (1,0) 으로 감싸 따낸다
    const { history } = replay(new Board(9), [play(1, 0, 1, 'BLACK'), play(2, 0, 0, 'WHITE'), play(3, 1, 0, 'BLACK')]);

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

    const seeded = replay(new Board(9), [...ops.slice(0, 6), play(7, 1, 1, 'WHITE'), play(8, 1, 2, 'BLACK')]);

    expect(seeded.rejected).toEqual([]);
    expect(seeded.history.lastBoard.get({ y: 1, x: 1 })).toBe(Stone.EMPTY);

    // 백이 곧바로 되따내려 하면(패) 거부된다
    const withKo = replay(new Board(9), [
      ...ops.slice(0, 6),
      play(7, 1, 1, 'WHITE'),
      play(8, 1, 2, 'BLACK'),
      play(9, 1, 1, 'WHITE'),
    ]);

    expect(withKo.rejected).toEqual([9]);
  });

  it('자살수는 버린다', () => {
    // 백이 스스로 활로 없는 자리에 놓는다
    const { rejected } = replay(new Board(9), [
      play(1, 0, 1, 'BLACK'),
      play(2, 8, 8, 'WHITE'),
      play(3, 1, 0, 'BLACK'),
      play(4, 0, 0, 'WHITE'), // 활로 0 → 자살수
    ]);

    expect(rejected).toEqual([4]);
  });

  it('이미 돌이 있는 자리는 버린다', () => {
    const { rejected, history } = replay(new Board(9), [play(1, 3, 3, 'BLACK'), play(2, 3, 3, 'WHITE')]);

    expect(rejected).toEqual([2]);
    expect(history.moves).toHaveLength(1);
  });

  it('패스는 반상을 그대로 두고 수순에만 남는다', () => {
    const { history } = replay(new Board(9), [
      play(1, 3, 3, 'BLACK'),
      { seq: 2, actorId: 'u1', kind: 'pass', payload: { stone: 'WHITE' } },
    ]);

    expect(history.moves).toHaveLength(2);
    expect(history.moves[1] && Move.isPass(history.moves[1])).toBe(true);
    expect(history.boards[1]?.equals(history.boards[2])).toBe(true);
  });
});

describe('turnAt', () => {
  it('시작은 흑', () => {
    const { history } = replay(new Board(9), []);

    expect(turnAt(history, 0)).toBe(Stone.BLACK);
  });

  it('직전 착수의 반대 색이 다음 차례다', () => {
    const { history } = replay(new Board(9), [play(1, 3, 3, 'BLACK'), play(2, 5, 5, 'WHITE')]);

    expect(turnAt(history, 1)).toBe(Stone.WHITE);
    expect(turnAt(history, 2)).toBe(Stone.BLACK);
  });
});

describe('classifyArrival', () => {
  it('바로 다음 수는 그대로 적용한다', () => {
    expect(classifyArrival(6, 0, 5)).toBe('apply');
  });

  it('사이가 비면 재동기화한다', () => {
    expect(classifyArrival(8, 0, 5)).toBe('resync');
  });

  it('이미 반영한 수는 무시한다', () => {
    expect(classifyArrival(4, 0, 5)).toBe('duplicate');
  });

  it('절단으로 seq 가 되돌아오면 로컬 절단으로 처리한다', () => {
    // view_index=3 에서 착수 → seq 4, 5~7 절단. 내 lastSeq 는 7
    expect(classifyArrival(4, 3, 7)).toBe('truncate');
  });

  it('절단이 내가 모르는 구간까지 건너뛰면 재동기화한다', () => {
    expect(classifyArrival(9, 2, 5)).toBe('resync');
  });
});

describe('parseBoardOp', () => {
  it('정상 행을 좁힌다', () => {
    expect(parseBoardOp({ seq: 1, actor_id: 'u1', kind: 'play', payload: { y: 3, x: 3, stone: 'BLACK' } })).toEqual(
      play(1, 3, 3, 'BLACK'),
    );
  });

  it('색이 없거나 좌표가 빠진 행은 버린다', () => {
    expect(parseBoardOp({ seq: 1, actor_id: 'u1', kind: 'play', payload: { y: 3, x: 3 } })).toBeNull();
    expect(parseBoardOp({ seq: 1, actor_id: 'u1', kind: 'play', payload: { stone: 'BLACK' } })).toBeNull();
    expect(parseBoardOp({ seq: 1, actor_id: 'u1', kind: 'resign', payload: { stone: 'BLACK' } })).toBeNull();
    expect(parseBoardOp({ seq: 1, actor_id: 'u1', kind: 'play', payload: null })).toBeNull();
  });
});
