import { describe, it, expect } from 'vitest';

import {
  appendSample,
  applyCursorSamples,
  cursorPosition,
  encodeSamples,
  findStaleCursors,
  isCursorSettled,
  parseCursorPayload,
  roundCoord,
  CURSOR_MAX_SAMPLES,
  CURSOR_PLAYBACK_DELAY_MS,
  CURSOR_SAMPLE_MS,
  type CursorSample,
  type CursorState,
} from '@/features/rooms/realtime/cursor';

const sample = (x: number, y: number, t: number): CursorSample => ({ x, y, t });

describe('appendSample', () => {
  it('빈 버퍼에는 그대로 추가한다.', () => {
    expect(appendSample([], sample(0.1, 0.1, 0))).toEqual([sample(0.1, 0.1, 0)]);
  });

  it('직전 샘플과 같은 자리면 버퍼를 그대로 돌려준다.', () => {
    const buffer = [sample(0.1, 0.1, 0)];

    expect(appendSample(buffer, sample(0.1, 0.1, 20))).toBe(buffer);
  });

  it('마지막 샘플이 그 앞 샘플과 샘플 간격보다 가까우면 최신 샘플로 덮어쓴다.', () => {
    const buffer = [sample(0, 0, 0), sample(0.1, 0.1, 8)];

    expect(appendSample(buffer, sample(0.2, 0.2, 12))).toEqual([sample(0, 0, 0), sample(0.2, 0.2, 12)]);
  });

  it('간격이 충분하면 덧붙인다.', () => {
    const buffer = [sample(0, 0, 0), sample(0.1, 0.1, CURSOR_SAMPLE_MS)];

    expect(appendSample(buffer, sample(0.2, 0.2, CURSOR_SAMPLE_MS + 4))).toHaveLength(3);
  });

  it('120Hz 이벤트가 들어와도 샘플 간격을 지키고, 버퍼 끝은 항상 최신 좌표다.', () => {
    let buffer: CursorSample[] = [];

    for (let t = 0; t <= 32; t += 8) buffer = appendSample(buffer, sample(t / 100, 0, t));

    expect(buffer.at(-1)).toEqual(sample(0.32, 0, 32));
    buffer.slice(1, -1).forEach((item, i) => {
      expect(item.t - buffer[i]!.t).toBeGreaterThanOrEqual(CURSOR_SAMPLE_MS);
    });
  });

  it('상한을 넘으면 오래된 샘플부터 버린다.', () => {
    let buffer: CursorSample[] = [];

    for (let i = 0; i < CURSOR_MAX_SAMPLES + 2; i += 1) buffer = appendSample(buffer, sample(i / 10, 0, i * 20));

    expect(buffer).toHaveLength(CURSOR_MAX_SAMPLES);
    expect(buffer.at(-1)!.x).toBe((CURSOR_MAX_SAMPLES + 1) / 10);
  });
});

describe('encodeSamples / roundCoord', () => {
  it('좌표는 소수 4자리, 시각은 정수 ms 로 직렬화한다.', () => {
    expect(roundCoord(0.123456)).toBe(0.1235);
    expect(encodeSamples([sample(0.1235, 0.5, 10.6)])).toEqual([[0.1235, 0.5, 11]]);
  });
});

describe('parseCursorPayload', () => {
  it('올바른 페이로드를 샘플로 바꾼다.', () => {
    expect(
      parseCursorPayload({
        u: 'a',
        s: [
          [0.1, 0.2, 10],
          [0.3, 0.4, 26],
        ],
      }),
    ).toEqual({ userId: 'a', samples: [sample(0.1, 0.2, 10), sample(0.3, 0.4, 26)] });
  });

  it('형식이 틀리면 null 이다.', () => {
    expect(parseCursorPayload(null)).toBeNull();
    expect(parseCursorPayload({ u: 1, s: [[0, 0, 0]] })).toBeNull();
    expect(parseCursorPayload({ u: 'a', s: [] })).toBeNull();
    expect(parseCursorPayload({ u: 'a', s: [[0, 0]] })).toBeNull();
    expect(parseCursorPayload({ u: 'a', s: [[0, Number.NaN, 0]] })).toBeNull();
    expect(
      parseCursorPayload({ u: 'a', s: Array.from({ length: CURSOR_MAX_SAMPLES + 1 }, (_, i) => [0, 0, i]) }),
    ).toBeNull();
  });

  it('시각이 거꾸로 가는 샘플은 버린다.', () => {
    expect(
      parseCursorPayload({
        u: 'a',
        s: [
          [0.1, 0.1, 20],
          [0.2, 0.2, 10],
        ],
      })?.samples,
    ).toEqual([sample(0.1, 0.1, 20)]);
  });
});

describe('applyCursorSamples', () => {
  it('첫 패킷은 그대로 버퍼가 되고, 오프셋은 수신 시각 − 마지막 샘플 시각이다.', () => {
    const state = applyCursorSamples(undefined, [sample(0.1, 0.1, 84), sample(0.2, 0.2, 100)], 1100)!;

    expect(state.samples).toHaveLength(2);
    expect(state.offset).toBe(1000);
    expect(state.lastUpdate).toBe(1100);
  });

  it('지터로 늦게 온 패킷은 오프셋을 끌어올리지 않는다 (관측 최솟값 + 느린 상향만).', () => {
    const first = applyCursorSamples(undefined, [sample(0, 0, 100)], 1100)!;
    // 발신 33ms 뒤 샘플이 50ms 뒤에 도착 (17ms 늦음)
    const second = applyCursorSamples(first, [sample(0.1, 0.1, 133)], 1150)!;

    expect(second.offset).toBeCloseTo(1000.5); // 50ms × 0.01 만큼만 오른다
  });

  it('더 빨리 도착한 패킷은 오프셋을 즉시 낮춘다.', () => {
    const first = applyCursorSamples(undefined, [sample(0, 0, 100)], 1120)!; // 오프셋 1020 (첫 패킷이 늦었다)
    const second = applyCursorSamples(first, [sample(0.1, 0.1, 133)], 1135)!; // 관측 1002

    expect(second.offset).toBe(1002);
  });

  it('멈췄다가 다시 움직이면 직전 자리에 머무는 정지 지점을 끼워 넣는다.', () => {
    const first = applyCursorSamples(undefined, [sample(0.1, 0.1, 100)], 1100)!;
    const second = applyCursorSamples(first, [sample(0.2, 0.2, 5000)], 6000)!;

    expect(second.samples).toEqual([
      sample(0.1, 0.1, 100),
      sample(0.1, 0.1, 5000 - CURSOR_SAMPLE_MS),
      sample(0.2, 0.2, 5000),
    ]);
  });

  it('발신 측 시계가 되감기면(새로고침) 새로 시작한다.', () => {
    const first = applyCursorSamples(undefined, [sample(0.1, 0.1, 90_000)], 100_000)!;
    const second = applyCursorSamples(first, [sample(0.5, 0.5, 20)], 101_000)!;

    expect(second.samples).toEqual([sample(0.5, 0.5, 20)]);
    expect(second.offset).toBe(101_000 - 20);
  });

  it('이미 받은 시각 이하의 샘플은 다시 넣지 않는다.', () => {
    const first = applyCursorSamples(undefined, [sample(0, 0, 100), sample(0.1, 0.1, 116)], 1116)!;
    const second = applyCursorSamples(first, [sample(0.1, 0.1, 116), sample(0.2, 0.2, 132)], 1132)!;

    expect(second.samples.map((item) => item.t)).toEqual([100, 116, 132]);
  });

  it('재생이 끝난 샘플은 걷어내되, 재생 시각 직전 샘플 하나는 남긴다.', () => {
    let state = applyCursorSamples(undefined, [sample(0, 0, 0)], 1000)!; // 오프셋 1000

    for (let t = 16; t <= 320; t += 16) state = applyCursorSamples(state, [sample(t / 1000, 0, t)], 1000 + t)!;

    const playback = 1320 - state.offset - CURSOR_PLAYBACK_DELAY_MS;

    expect(state.samples[0]!.t).toBeLessThanOrEqual(playback);
    expect(state.samples[1]!.t).toBeGreaterThan(playback);
  });

  it('빈 샘플이면 이전 상태를 그대로 돌려준다.', () => {
    const first = applyCursorSamples(undefined, [sample(0, 0, 0)], 1000);

    expect(applyCursorSamples(first, [], 1100)).toBe(first);
  });
});

describe('cursorPosition', () => {
  const state: CursorState = { samples: [sample(0, 0, 0), sample(1, 1, 100)], offset: 1000, lastUpdate: 1100 };

  it('재생 시각(now − offset − 지연)을 사이에 둔 두 샘플을 선형 보간한다.', () => {
    expect(cursorPosition(state, 1000 + CURSOR_PLAYBACK_DELAY_MS + 50)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('첫 샘플 이전이면 첫 샘플, 마지막 샘플 이후면 마지막 샘플에 머문다 (외삽하지 않는다).', () => {
    expect(cursorPosition(state, 1000)).toEqual({ x: 0, y: 0 });
    expect(cursorPosition(state, 5000)).toEqual({ x: 1, y: 1 });
  });

  it('회귀: 패킷이 몰려 도착해도 경로 밖으로 튀지 않고 뒤로 가지도 않는다.', () => {
    // 발신은 33ms 간격, 도착은 두 패킷이 2ms 간격으로 몰림
    let next = applyCursorSamples(undefined, [sample(0, 0, 0), sample(0.1, 0.1, 16)], 1016)!;

    next = applyCursorSamples(next, [sample(0.2, 0.2, 33), sample(0.3, 0.3, 49)], 1080)!;
    next = applyCursorSamples(next, [sample(0.4, 0.4, 66), sample(0.5, 0.5, 82)], 1082)!;

    let prevX = -Infinity;

    for (let now = 1082; now <= 1300; now += 4) {
      const pos = cursorPosition(next, now);

      expect(pos.x).toBeCloseTo(pos.y); // 실제 경로(y = x) 위
      expect(pos.x).toBeGreaterThanOrEqual(prevX - 1e-9);
      expect(pos.x).toBeLessThanOrEqual(0.5 + 1e-9);
      prevX = pos.x;
    }
  });

  it('멈췄다가 다시 움직이면 한 샘플 간격 안에 새 좌표에 닿는다.', () => {
    const first = applyCursorSamples(undefined, [sample(0.1, 0.1, 100)], 1100)!;
    const second = applyCursorSamples(first, [sample(0.2, 0.2, 5000)], 6000)!;
    // 재생 시각이 새 샘플(5000)에 닿는 수신 시각
    const arrive = 5000 + second.offset + CURSOR_PLAYBACK_DELAY_MS;

    expect(cursorPosition(second, arrive - CURSOR_SAMPLE_MS)).toEqual({ x: 0.1, y: 0.1 });
    expect(cursorPosition(second, arrive)).toEqual({ x: 0.2, y: 0.2 });
  });
});

describe('isCursorSettled', () => {
  const state: CursorState = { samples: [sample(0, 0, 0), sample(1, 1, 100)], offset: 1000, lastUpdate: 1100 };

  it('마지막 샘플을 재생하기 전에는 false 다.', () => {
    expect(isCursorSettled(state, 1000 + CURSOR_PLAYBACK_DELAY_MS + 50)).toBe(false);
  });

  it('마지막 샘플까지 재생하면 true 다.', () => {
    expect(isCursorSettled(state, 1000 + CURSOR_PLAYBACK_DELAY_MS + 100)).toBe(true);
  });
});

describe('findStaleCursors', () => {
  const state: CursorState = { samples: [sample(0, 0, 0)], offset: 1000, lastUpdate: 1000 };

  it('오래 갱신되지 않은 커서는 걷어낼 목록에 들어가야 한다.', () => {
    expect(findStaleCursors(new Map([['a', state]]), 1000 + 10_001)).toEqual(['a']);
  });

  it('stale 경계(정확히 staleMs)에서는 아직 걷어내지 않는다.', () => {
    expect(findStaleCursors(new Map([['a', state]]), 1000 + 10_000)).toEqual([]);
  });

  it('바뀐 게 없으면 빈 목록이고, 입력 Map 은 건드리지 않는다.', () => {
    const cursors = new Map([['a', state]]);

    expect(findStaleCursors(cursors, 1100)).toEqual([]);
    expect([...cursors.keys()]).toEqual(['a']);
  });

  it('일부만 stale 이면 그 커서만 돌려준다.', () => {
    const fresh: CursorState = { ...state, lastUpdate: 5000 };
    const cursors = new Map([
      ['a', state],
      ['b', fresh],
    ]);

    // a(lastUpdate 1000) 는 stale, b(lastUpdate 5000) 는 아직
    expect(findStaleCursors(cursors, 12_000)).toEqual(['a']);
    expect(cursors.size).toBe(2);
  });
});
