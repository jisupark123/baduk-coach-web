import { describe, it, expect } from 'vitest';

import {
  appendSample,
  applyCursorSamples,
  cursorPosition,
  encodeSamples,
  findStaleCursors,
  hasCursorAudience,
  isCursorSettled,
  parseCursorPayload,
  playbackDelay,
  roundCoord,
  CURSOR_MAX_PLAYBACK_DELAY_MS,
  CURSOR_MAX_RECEIVED_SAMPLES,
  CURSOR_MAX_SAMPLES,
  CURSOR_PLAYBACK_DELAY_MS,
  CURSOR_SAMPLE_MS,
  CURSOR_THROTTLE_MS,
  type CursorSample,
  type CursorState,
} from '@/features/rooms/realtime/cursor';

const sample = (x: number, y: number, t: number): CursorSample => ({ x, y, t });

/** 재생 지연이 기본값인 상태 */
const baseDelay = { delay: CURSOR_PLAYBACK_DELAY_MS, delayTarget: CURSOR_PLAYBACK_DELAY_MS };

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
      parseCursorPayload({ u: 'a', s: Array.from({ length: CURSOR_MAX_RECEIVED_SAMPLES + 1 }, (_, i) => [0, 0, i]) }),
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

  it('발신 측 시계가 1초보다 적게 되감긴 패킷은 순서가 뒤바뀐 늦은 패킷으로 보고 버린다.', () => {
    const first = applyCursorSamples(undefined, [sample(0.1, 0.1, 5000), sample(0.2, 0.2, 5016)], 6016)!;

    expect(applyCursorSamples(first, [sample(0.05, 0.05, 4983)], 6100)).toBe(first);
    // 경계(정확히 1초)까지는 버린다
    expect(applyCursorSamples(first, [sample(0.05, 0.05, 4016)], 6100)).toBe(first);
    // 넘으면 새로 시작한다
    expect(applyCursorSamples(first, [sample(0.05, 0.05, 4015)], 6100)!.samples).toEqual([sample(0.05, 0.05, 4015)]);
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

describe('applyCursorSamples — 재생 지연 조절', () => {
  /**
   * 발신 시계 0 에서 시작해 x 가 1ms 당 0.001 씩 늘어나는 궤적의 패킷(끝 시각 `end`).
   * 샘플 간격으로 전송 간격 하나를 채운다 — 품질 단계가 바뀌어도 직전 패킷과 끊김 없이 이어진다.
   */
  const packet = (end: number): CursorSample[] =>
    Array.from({ length: Math.ceil(CURSOR_THROTTLE_MS / CURSOR_SAMPLE_MS) }, (_, i) => i * CURSOR_SAMPLE_MS)
      .reverse()
      .map((back) => sample((end - back) / 1000, 0, end - back));

  /** 첫 패킷이 지연 없이 도착한 상태. 오프셋 1000, 마지막 샘플 시각 0 */
  const start = () => applyCursorSamples(undefined, [sample(0, 0, 0)], 1000)!;

  it('첫 패킷의 재생 지연은 기본값이다.', () => {
    const state = start();

    expect(state.delay).toBe(CURSOR_PLAYBACK_DELAY_MS);
    expect(state.delayTarget).toBe(CURSOR_PLAYBACK_DELAY_MS);
  });

  it('패킷이 제때 오면 재생 지연은 기본값에 머문다.', () => {
    let state = start();

    for (let end = CURSOR_THROTTLE_MS; end <= CURSOR_THROTTLE_MS * 20; end += CURSOR_THROTTLE_MS) {
      state = applyCursorSamples(state, packet(end), 1000 + end)!;
    }

    expect(state.delay).toBe(CURSOR_PLAYBACK_DELAY_MS);
    expect(state.delayTarget).toBe(CURSOR_PLAYBACK_DELAY_MS);
  });

  it('버퍼가 바닥난 뒤 도착한 패킷은 건너뛰지 않고 멈춘 자리에서 이어서 재생한다.', () => {
    const first = start();
    // 60ms 늦게 도착 — 기본 지연으로는 재생이 이미 직전 샘플(t=0)을 지나 멈춰 있다
    const arrive = 1000 + CURSOR_THROTTLE_MS + 60;

    expect(isCursorSettled(first, arrive)).toBe(true);

    const second = applyCursorSamples(first, packet(CURSOR_THROTTLE_MS), arrive)!;

    // 도착 직전과 같은 자리(직전 샘플)에서 다시 출발한다
    expect(cursorPosition(second, arrive)).toEqual(cursorPosition(first, arrive));
    expect(second.delay).toBeCloseTo(CURSOR_THROTTLE_MS + 60 - 0.01 * (CURSOR_THROTTLE_MS + 60));
    expect(isCursorSettled(second, arrive)).toBe(false);
  });

  it('바닥난 뒤에는 목표 지연에 여유를 얹고, 재생 지연은 목표까지 서서히 오른다.', () => {
    const arrive = 1000 + CURSOR_THROTTLE_MS + 60;
    const state = applyCursorSamples(start(), packet(CURSOR_THROTTLE_MS), arrive)!;

    expect(state.delayTarget).toBeCloseTo(state.delay + 10);
    expect(playbackDelay(state, arrive)).toBe(state.delay);
    expect(playbackDelay(state, arrive + 50)).toBeCloseTo(state.delay + 5);
    // 목표를 넘지 않는다
    expect(playbackDelay(state, arrive + 5000)).toBe(state.delayTarget);
  });

  it('재생 지연은 상한을 넘지 않는다.', () => {
    const state = applyCursorSamples(start(), packet(CURSOR_THROTTLE_MS), 1000 + CURSOR_THROTTLE_MS + 1000)!;

    expect(state.delay).toBe(CURSOR_MAX_PLAYBACK_DELAY_MS);
    expect(state.delayTarget).toBe(CURSOR_MAX_PLAYBACK_DELAY_MS);
  });

  it('같은 만큼 늦는 패킷이 이어지면 두 번째부터는 멈추지 않는다.', () => {
    const late = 60;
    let state = start();
    let stalls = 0;

    for (let i = 1; i <= 30; i += 1) {
      const end = CURSOR_THROTTLE_MS * i;
      const arrive = 1000 + end + late;

      // 다음 패킷이 도착하기 직전에 버퍼가 바닥나 있었는가
      if (i > 2 && isCursorSettled(state, arrive)) stalls += 1;

      state = applyCursorSamples(state, packet(end), arrive)!;
    }

    expect(stalls).toBe(0);
  });

  it('지터가 사라지면 목표 지연이 천천히 기본값으로 돌아가고, 그 아래로는 내려가지 않는다.', () => {
    let state = applyCursorSamples(start(), packet(CURSOR_THROTTLE_MS), 1000 + CURSOR_THROTTLE_MS + 60)!;
    const raised = state.delayTarget;

    // 이후 1초 동안은 제때 도착한다
    for (let i = 2; i <= 16; i += 1) {
      state = applyCursorSamples(state, packet(CURSOR_THROTTLE_MS * i), 1000 + CURSOR_THROTTLE_MS * i)!;
    }

    expect(state.delayTarget).toBeLessThan(raised);
    expect(state.delayTarget).toBeGreaterThan(CURSOR_PLAYBACK_DELAY_MS);

    // 충분히 오래 지나면 기본값
    for (let i = 17; i <= 400; i += 1) {
      state = applyCursorSamples(state, packet(CURSOR_THROTTLE_MS * i), 1000 + CURSOR_THROTTLE_MS * i)!;
    }

    expect(state.delay).toBe(CURSOR_PLAYBACK_DELAY_MS);
    expect(state.delayTarget).toBe(CURSOR_PLAYBACK_DELAY_MS);
  });

  it('멈췄다가 다시 움직인 패킷은 재생 지연을 늘리지 않는다.', () => {
    // 사용자가 5초 멈췄다가 움직였다 — 네트워크는 늦지 않았다
    const state = applyCursorSamples(start(), [sample(0.5, 0, 5000)], 6000)!;

    expect(state.delay).toBe(CURSOR_PLAYBACK_DELAY_MS);
    expect(state.delayTarget).toBe(CURSOR_PLAYBACK_DELAY_MS);
  });

  it('지터가 들쭉날쭉해도 커서는 뒤로 가지 않는다.', () => {
    const lateness = [0, 70, 5, 120, 0, 40, 90, 0, 0, 150, 10, 0];
    let state = start();
    let now = 1000;
    let prevX = -Infinity;

    lateness.forEach((late, index) => {
      const end = CURSOR_THROTTLE_MS * (index + 1);
      const arrive = Math.max(now, 1000 + end + late);

      for (; now < arrive; now += 4) {
        const { x } = cursorPosition(state, now);

        expect(x).toBeGreaterThanOrEqual(prevX);
        prevX = x;
      }

      state = applyCursorSamples(state, packet(end), arrive)!;
      now = arrive;
    });

    for (; now < 3000; now += 4) {
      const { x } = cursorPosition(state, now);

      expect(x).toBeGreaterThanOrEqual(prevX);
      prevX = x;
    }

    // 끝까지 재생한다
    expect(prevX).toBeCloseTo((CURSOR_THROTTLE_MS * lateness.length) / 1000);
  });
});

describe('applyCursorSamples — 통로 전환으로 순서가 뒤바뀐 패킷', () => {
  it('먼저 보낸 패킷 A 가 다음 패킷 B 보다 늦게 도착해도 커서는 뒤로 가지 않는다.', () => {
    const t = CURSOR_THROTTLE_MS;
    // 0 ~ t 구간 패킷이 정상 도착
    let state = applyCursorSamples(undefined, [sample(0, 0, 0), sample(0.1, 0, t)], 1000 + t)!;
    // A(t ~ 2t, 느린 통로)보다 B(2t ~ 3t, 빠른 통로)가 먼저 도착
    const packetA = [sample(0.15, 0, t + CURSOR_SAMPLE_MS), sample(0.2, 0, 2 * t)];
    const packetB = [sample(0.25, 0, 2 * t + CURSOR_SAMPLE_MS), sample(0.3, 0, 3 * t)];
    const arriveB = 1000 + 3 * t;
    const arriveA = arriveB + 40;
    let prevX = -Infinity;

    const sweep = (from: number, to: number) => {
      for (let now = from; now < to; now += 2) {
        const { x } = cursorPosition(state, now);

        expect(x).toBeGreaterThanOrEqual(prevX - 1e-9);
        prevX = x;
      }
    };

    sweep(1000 + t, arriveB);
    state = applyCursorSamples(state, packetB, arriveB)!;
    sweep(arriveB, arriveA);

    const beforeA = state;

    state = applyCursorSamples(state, packetA, arriveA)!;

    expect(state).toBe(beforeA);

    sweep(arriveA, arriveA + 1000);

    expect(prevX).toBeCloseTo(0.3);
  });
});

describe('cursorPosition', () => {
  const state: CursorState = {
    samples: [sample(0, 0, 0), sample(1, 1, 100)],
    offset: 1000,
    lastUpdate: 1100,
    ...baseDelay,
  };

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
  const state: CursorState = {
    samples: [sample(0, 0, 0), sample(1, 1, 100)],
    offset: 1000,
    lastUpdate: 1100,
    ...baseDelay,
  };

  it('마지막 샘플을 재생하기 전에는 false 다.', () => {
    expect(isCursorSettled(state, 1000 + CURSOR_PLAYBACK_DELAY_MS + 50)).toBe(false);
  });

  it('마지막 샘플까지 재생하면 true 다.', () => {
    expect(isCursorSettled(state, 1000 + CURSOR_PLAYBACK_DELAY_MS + 100)).toBe(true);
  });
});

describe('findStaleCursors', () => {
  const state: CursorState = { samples: [sample(0, 0, 0)], offset: 1000, lastUpdate: 1000, ...baseDelay };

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

describe('hasCursorAudience', () => {
  it.each([
    ['Presence 가 아직 동기화되지 않았으면 받을 사람이 없다.', [], false],
    ['접속자가 나뿐이면 받을 사람이 없다.', ['me'], false],
    ['나 말고 접속자가 있으면 받을 사람이 있다.', ['me', 'other'], true],
    ['내가 아직 Presence 에 잡히지 않았어도 다른 접속자가 있으면 받을 사람이 있다.', ['other'], true],
  ])('%s', (_name, onlineIds, expected) => {
    expect(hasCursorAudience(new Set(onlineIds), 'me')).toBe(expected);
  });
});
