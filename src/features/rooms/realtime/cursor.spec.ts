import { describe, it, expect } from 'vitest';

import {
  applyCursorMove,
  cursorPosition,
  isCursorSettled,
  pruneStaleCursors,
  type CursorState,
} from '@/features/rooms/realtime/cursor';

describe('applyCursorMove', () => {
  it('첫 좌표는 보간 없이 그 자리에서 시작해야 한다.', () => {
    const state = applyCursorMove(undefined, { x: 0.3, y: 0.4 }, 100, 1000);

    expect(state.from).toEqual({ x: 0.3, y: 0.4 });
    expect(state.to).toEqual({ x: 0.3, y: 0.4 });
    expect(state.duration).toBe(0);
    expect(cursorPosition(state, 1000)).toEqual({ x: 0.3, y: 0.4 });
  });

  it('두 번째 수신 시 from 은 수신 시점의 화면 위치(선분 중간)이고 to 는 새 좌표여야 한다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 0, 1000);
    // first 는 duration 0 이라 1000~1040 사이 어느 시점에도 화면 위치는 (0, 0)
    const second = applyCursorMove(first, { x: 0.4, y: 0.8 }, 40, 1040); // 발신 간격 40ms

    expect(second.from).toEqual({ x: 0, y: 0 });
    expect(second.to).toEqual({ x: 0.4, y: 0.8 });
    expect(second.duration).toBe(40);
  });

  it('duration 은 발신 간격 기준이다 — 도착이 몰려도(2ms) 발신 간격(40ms)을 쓴다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 0, 1000);
    // 발신 측은 40ms 간격으로 보냈지만, 네트워크 지터로 2ms 간격으로 몰려 도착
    const second = applyCursorMove(first, { x: 0.4, y: 0.4 }, 40, 1002);

    expect(second.duration).toBe(40);
  });

  it('회귀: 도착이 몰려도 튀지 않는다 — 임의 시각의 position 이 항상 마지막 두 점을 잇는 선분 범위 안에 있다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 0, 1000);
    const second = applyCursorMove(first, { x: 0.1, y: 0.1 }, 40, 1000); // 도착 0ms 간격(극단 지터)
    const third = applyCursorMove(second, { x: 0.2, y: 0.2 }, 80, 1002); // 도착 2ms 간격

    // third 의 관점에서 화면 위치는 second.from(수신 시점 위치, [0,0.1] 범위 안)에서 시작해
    // third.to = (0.2, 0.2) 로 이어진다 — 어느 시점을 봐도 [second.from, third.to] 범위를 벗어나지 않는다
    for (let dt = 0; dt <= 200; dt += 10) {
      const pos = cursorPosition(third, 1002 + dt);

      expect(pos.x).toBeGreaterThanOrEqual(Math.min(third.from.x, third.to.x) - 1e-9);
      expect(pos.x).toBeLessThanOrEqual(Math.max(third.from.x, third.to.x) + 1e-9);
      expect(pos.y).toBeGreaterThanOrEqual(Math.min(third.from.y, third.to.y) - 1e-9);
      expect(pos.y).toBeLessThanOrEqual(Math.max(third.from.y, third.to.y) + 1e-9);
    }
  });

  it('발신 간격이 0이면 도착 간격으로 대체하고 clamp 범위를 지킨다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 100, 1000);
    const second = applyCursorMove(first, { x: 0.1, y: 0.1 }, 100, 1050); // 발신 간격 0, 도착 간격 50ms

    expect(second.duration).toBe(50);
  });

  it('발신 간격이 음수이면 도착 간격으로 대체한다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 100, 1000);
    const second = applyCursorMove(first, { x: 0.1, y: 0.1 }, 50, 1060); // 발신 t 역전, 도착 간격 60ms

    expect(second.duration).toBe(60);
  });

  it('발신 간격이 NaN 이면 도착 간격으로 대체한다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, NaN, 1000);
    const second = applyCursorMove(first, { x: 0.1, y: 0.1 }, NaN, 1070);

    expect(second.duration).toBe(70);
  });

  it('대체한 도착 간격도 MIN_SEGMENT_MS 미만이면 하한으로 clamp 한다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 100, 1000);
    const second = applyCursorMove(first, { x: 0.1, y: 0.1 }, 100, 1003); // 도착 간격 3ms

    expect(second.duration).toBe(16);
  });

  it('발신 간격이 MAX_SEGMENT_MS 를 넘으면 상한으로 clamp 한다.', () => {
    const first = applyCursorMove(undefined, { x: 0, y: 0 }, 0, 1000);
    const second = applyCursorMove(first, { x: 0.1, y: 0.1 }, 5000, 6000); // 발신 간격 5000ms

    expect(second.duration).toBe(120);
  });
});

describe('cursorPosition', () => {
  it('duration 0 이면 to 를 그대로 돌려준다.', () => {
    const state: CursorState = {
      from: { x: 0, y: 0 },
      to: { x: 0.5, y: 0.5 },
      startedAt: 1000,
      duration: 0,
      sentAt: 0,
      lastUpdate: 1000,
    };

    expect(cursorPosition(state, 1000)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('절반 시간이 지나면 중간점을 돌려준다.', () => {
    const state: CursorState = {
      from: { x: 0, y: 0 },
      to: { x: 1, y: 1 },
      startedAt: 1000,
      duration: 40,
      sentAt: 0,
      lastUpdate: 1000,
    };

    expect(cursorPosition(state, 1020)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('duration 이 지나면 to 에 고정된다.', () => {
    const state: CursorState = {
      from: { x: 0, y: 0 },
      to: { x: 1, y: 1 },
      startedAt: 1000,
      duration: 40,
      sentAt: 0,
      lastUpdate: 1000,
    };

    expect(cursorPosition(state, 1200)).toEqual({ x: 1, y: 1 });
  });
});

describe('isCursorSettled', () => {
  it('duration 이 지나기 전에는 false 다.', () => {
    const state: CursorState = {
      from: { x: 0, y: 0 },
      to: { x: 1, y: 1 },
      startedAt: 1000,
      duration: 40,
      sentAt: 0,
      lastUpdate: 1000,
    };

    expect(isCursorSettled(state, 1020)).toBe(false);
  });

  it('duration 이 지나면 true 다.', () => {
    const state: CursorState = {
      from: { x: 0, y: 0 },
      to: { x: 1, y: 1 },
      startedAt: 1000,
      duration: 40,
      sentAt: 0,
      lastUpdate: 1000,
    };

    expect(isCursorSettled(state, 1040)).toBe(true);
  });
});

describe('pruneStaleCursors', () => {
  const state: CursorState = {
    from: { x: 0, y: 0 },
    to: { x: 1, y: 1 },
    startedAt: 1000,
    duration: 40,
    sentAt: 0,
    lastUpdate: 1000,
  };

  it('오래 갱신되지 않은 커서는 지워야 한다.', () => {
    const next = pruneStaleCursors({ a: state }, 1000 + 10_001);

    expect(next).toEqual({});
  });

  it('바뀐 게 없으면 입력 객체를 그대로 돌려줘야 한다.', () => {
    const cursors = { a: state };

    expect(pruneStaleCursors(cursors, 1100)).toBe(cursors);
  });

  it('일부만 stale 이면 나머지만 남긴 새 객체를 돌려준다.', () => {
    const fresh: CursorState = { ...state, lastUpdate: 5000 };
    const cursors = { a: state, b: fresh };
    const next = pruneStaleCursors(cursors, 12_000); // a(lastUpdate 1000) 는 stale, b(lastUpdate 5000) 는 아직

    expect(next).not.toBe(cursors);
    expect(next).toEqual({ b: fresh });
  });
});
