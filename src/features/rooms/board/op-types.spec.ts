import { describe, expect, it } from 'vitest';

import {
  classifyArrival,
  parseBoardOp,
  parseBoardOps,
  type BoardOp,
  type BoardOpRow,
} from '@/features/rooms/board/op-types';

const play = (seq: number, y: number, x: number, stone: 'BLACK' | 'WHITE'): BoardOp => ({
  seq,
  actorId: 'u1',
  kind: 'play',
  payload: { y, x, stone },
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

  it('broadcast 페이로드의 덧붙은 필드(truncated 등)는 무시한다', () => {
    expect(
      parseBoardOp({
        seq: 2,
        actor_id: 'u1',
        kind: 'pass',
        payload: { stone: 'WHITE' },
        truncated: 3,
      } as BoardOpRow),
    ).toEqual({ seq: 2, actorId: 'u1', kind: 'pass', payload: { stone: 'WHITE' } });
  });
});

describe('parseBoardOps', () => {
  it('형식이 틀린 행만 버리고 순서를 유지한다', () => {
    expect(
      parseBoardOps([
        { seq: 1, actor_id: 'u1', kind: 'play', payload: { y: 3, x: 3, stone: 'BLACK' } },
        { seq: 2, actor_id: 'u1', kind: 'resign', payload: { stone: 'WHITE' } },
        { seq: 3, actor_id: 'u1', kind: 'play', payload: { y: 4, x: 4, stone: 'BLACK' } },
      ]),
    ).toEqual([play(1, 3, 3, 'BLACK'), play(3, 4, 4, 'BLACK')]);
  });

  it('조회 결과가 없으면 빈 목록이다', () => {
    expect(parseBoardOps(null)).toEqual([]);
    expect(parseBoardOps(undefined)).toEqual([]);
    expect(parseBoardOps([])).toEqual([]);
  });
});
