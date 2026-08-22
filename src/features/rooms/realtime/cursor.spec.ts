import { describe, it, expect } from 'vitest';

import { applyCursorMove, stepCursor, stepCursors, type CursorState } from '@/features/rooms/realtime/cursor';

describe('applyCursorMove', () => {
  it('첫 좌표는 보간 없이 그 자리에서 시작해야 한다.', () => {
    const state = applyCursorMove(undefined, { x: 0.3, y: 0.4 }, 1000);

    expect(state.current).toEqual({ x: 0.3, y: 0.4 });
    expect(state.target).toEqual({ x: 0.3, y: 0.4 });
    expect(state.velocity).toEqual({ x: 0, y: 0 });
  });

  it('속도는 수신 간격 기준으로 계산되어야 한다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 1000);
    const second = applyCursorMove(first, { x: 0.1, y: 0.2 }, 1100); // 100ms 뒤

    expect(second.velocity.x).toBeCloseTo(1); // 0.1 / 0.1s
    expect(second.velocity.y).toBeCloseTo(2);
    expect(second.current).toEqual({ x: 0, y: 0 }); // 목표만 갱신, 현재 위치는 보간에 맡긴다
  });

  it('같은 시각에 두 번 들어와도 속도가 폭주하지 않아야 한다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 1000);
    const second = applyCursorMove(first, { x: 0.5, y: 0.5 }, 1000);

    expect(second.velocity).toEqual(first.velocity);
  });
});

describe('stepCursor', () => {
  it('목표점 방향으로 다가가야 한다.', () => {
    const state: CursorState = {
      current: { x: 0, y: 0 },
      target: { x: 1, y: 1 },
      velocity: { x: 0, y: 0 },
      lastUpdate: 0,
    };
    const stepped = stepCursor(state);

    expect(stepped.current.x).toBeGreaterThan(0);
    expect(stepped.current.x).toBeLessThan(1);
  });

  it('충분히 도착했으면 같은 객체를 돌려 리렌더를 막아야 한다.', () => {
    const state: CursorState = {
      current: { x: 0.5, y: 0.5 },
      target: { x: 0.5, y: 0.5 },
      velocity: { x: 0, y: 0 },
      lastUpdate: 0,
    };

    expect(stepCursor(state)).toBe(state);
  });

  it('반복하면 목표점에 수렴해야 한다.', () => {
    let state: CursorState = {
      current: { x: 0, y: 0 },
      target: { x: 1, y: 1 },
      velocity: { x: 0, y: 0 },
      lastUpdate: 0,
    };

    for (let i = 0; i < 100; i += 1) state = stepCursor(state);

    expect(state.current.x).toBeCloseTo(1, 2);
    expect(state.current.y).toBeCloseTo(1, 2);
  });
});

describe('stepCursors', () => {
  const moving: CursorState = {
    current: { x: 0, y: 0 },
    target: { x: 1, y: 1 },
    velocity: { x: 0, y: 0 },
    lastUpdate: 1000,
  };

  it('오래 갱신되지 않은 커서는 지워야 한다.', () => {
    const next = stepCursors({ a: moving }, 1000 + 10_001);

    expect(next).toEqual({});
  });

  it('모두 제자리면 입력 객체를 그대로 돌려줘야 한다.', () => {
    const settled: Record<string, CursorState> = {
      a: { current: { x: 0.5, y: 0.5 }, target: { x: 0.5, y: 0.5 }, velocity: { x: 0, y: 0 }, lastUpdate: 1000 },
    };

    expect(stepCursors(settled, 1100)).toBe(settled);
  });

  it('움직이는 커서만 갱신해 새 객체를 만들어야 한다.', () => {
    const cursors = { a: moving };
    const next = stepCursors(cursors, 1100);

    expect(next).not.toBe(cursors);
    expect(next.a.current.x).toBeGreaterThan(0);
  });
});
