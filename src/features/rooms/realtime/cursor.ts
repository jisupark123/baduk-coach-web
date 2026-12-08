/**
 * 커서 broadcast 모델.
 *
 * 커서는 유실을 허용하는 레이어다 — DB 에 저장하지 않고 Presence 로도 보내지 않는다
 * (Presence track 으로 커서를 흘리면 채널이 포화된다).
 * 색·닉네임은 페이로드에 싣지 않는다. 단일 출처는 `room_members.color` 다.
 *
 * 흐름: 발신 측은 포인터 좌표를 `CURSOR_SAMPLE_MS` 간격으로 샘플링해 두었다가
 * `CURSOR_THROTTLE_MS` 마다 묶어서 한 번에 보낸다 (Realtime 쿼터는 메시지 수 기준이라 묶어도
 * 비용은 같고 궤적 정보는 몇 배가 된다). 수신 측은 샘플을 버퍼에 쌓고, "지금보다
 * `CURSOR_PLAYBACK_DELAY_MS` 이전" 시점을 보간해 그린다 — 다음 패킷이 조금 늦게 와도 버퍼가
 * 흡수하므로 멈칫거리지 않는다.
 */

/** 커서 이동. 좌표는 반상 영역 기준 정규화 실수(0~1) — 교차점으로 반올림하면 커서가 툭툭 끊긴다 */
export const CURSOR_EVENT = 'cursor';
/** 커서가 반상 밖으로 나감 */
export const CURSOR_LEAVE_EVENT = 'cursor_leave';

/** 커서 전송 간격(ms, 약 30Hz). Supabase Realtime 메시지 한도 대비 여유를 둔다 */
export const CURSOR_THROTTLE_MS = 33;

/** 샘플 간격(ms, 약 60Hz). 전송 한 번에 이 간격의 샘플 2~3개가 실린다 */
export const CURSOR_SAMPLE_MS = 16;

/** 패킷 하나에 싣는 샘플 수 상한. 수신 측 검증에도 쓴다 */
export const CURSOR_MAX_SAMPLES = 4;

/**
 * 재생 지연(ms). 전송 간격 + 네트워크 지터 여유.
 *
 * 짧을수록 즉각적이지만 다음 패킷이 늦을 때 버퍼가 바닥나 커서가 잠깐 멈춘다.
 * 바닥나도 마지막 좌표에서 멈출 뿐 경로 밖으로 튀지는 않는다(외삽하지 않는다).
 */
export const CURSOR_PLAYBACK_DELAY_MS = 50;

/** 이 시간 동안 갱신이 없으면 커서를 지운다 (탭 종료·네트워크 단절로 leave 를 못 받은 경우) */
export const CURSOR_STALE_MS = 10_000;

/** 연속 샘플 간격이 이보다 길면 "멈춰 있다가 다시 출발"로 본다 */
const IDLE_GAP_MS = CURSOR_THROTTLE_MS * 3;

/**
 * 시계 오프셋 추정치가 관측 없이 올라갈 수 있는 속도(ms/ms).
 * 오프셋은 관측 최솟값이라 네트워크 지연이 영구히 늘면 너무 낮게 고정된다 — 천천히 끌어올려 다시 맞춘다.
 */
const OFFSET_DRIFT = 0.01;

/** 수신 버퍼에 남기는 샘플 수 상한 (재생이 끝난 샘플은 그 전에 걷어낸다) */
const MAX_BUFFERED_SAMPLES = 32;

/** 좌표 반올림 단위. 42rem(672px) 판 기준 0.07px — 화면상 차이가 없고 페이로드만 줄어든다 */
const COORD_PRECISION = 1e4;

export type Point = { x: number; y: number };

/** 좌표 + 발신 측 performance.now()(ms). 기기마다 절대값이 다르므로 같은 발신자의 샘플끼리만 비교한다 */
export type CursorSample = Point & { t: number };

export type CursorPayload = {
  /** 보낸 사람 user_id */
  u: string;
  /** 샘플 목록 `[x, y, t]`. t 오름차순 */
  s: [number, number, number][];
};

export type CursorLeavePayload = {
  u: string;
};

export type CursorState = {
  /** 아직 재생할 샘플(발신 시계, t 오름차순). 재생 시각 직전 샘플 하나는 보간 시작점으로 남아 있다 */
  samples: CursorSample[];
  /** (수신 시각 − 발신 시각) 추정치. 관측 최솟값을 쓴다 — 지터로 늦게 온 패킷에 끌려가지 않는다 */
  offset: number;
  /** 마지막 수신 시각 (수신 측 performance.now()). stale 판정용 */
  lastUpdate: number;
};

function lerp(a: number, b: number, p: number): number {
  return a + (b - a) * p;
}

/** 지금 화면에 그려야 할 발신 측 시각 */
function playbackTime(state: CursorState, now: number): number {
  return now - state.offset - CURSOR_PLAYBACK_DELAY_MS;
}

/** 정규화 좌표 반올림 */
export function roundCoord(value: number): number {
  return Math.round(value * COORD_PRECISION) / COORD_PRECISION;
}

/**
 * 발신 버퍼에 샘플을 추가한다.
 *
 * 포인터 이벤트는 화면 주사율(60~120Hz)로 들어오지만 샘플은 `CURSOR_SAMPLE_MS` 간격이면 충분하다.
 * 마지막 샘플이 그 앞 샘플과 너무 가까우면 새 샘플로 덮어써서, 간격은 지키면서도 버퍼 끝은 항상
 * 최신 좌표가 되게 한다 — 그래야 마우스를 멈췄을 때 마지막으로 보내는 좌표가 실제 멈춘 자리다.
 */
export function appendSample(buffer: CursorSample[], sample: CursorSample): CursorSample[] {
  const last = buffer.at(-1);

  // 같은 자리면 보낼 이유가 없다
  if (last && last.x === sample.x && last.y === sample.y) return buffer;

  const beforeLast = buffer.at(-2);

  if (last && beforeLast && last.t - beforeLast.t < CURSOR_SAMPLE_MS) {
    return [...buffer.slice(0, -1), sample];
  }

  const next = [...buffer, sample];

  return next.length > CURSOR_MAX_SAMPLES ? next.slice(-CURSOR_MAX_SAMPLES) : next;
}

/** 전송용 직렬화 */
export function encodeSamples(samples: CursorSample[]): CursorPayload['s'] {
  return samples.map(({ x, y, t }) => [x, y, Math.round(t)]);
}

/**
 * 수신 페이로드 검증 + 역직렬화. 같은 방 참가자가 보낸 것이라도 형식을 믿지 않는다.
 * 형식이 틀리면 null.
 */
export function parseCursorPayload(payload: unknown): { userId: string; samples: CursorSample[] } | null {
  if (typeof payload !== 'object' || payload === null) return null;

  const { u, s } = payload as Partial<CursorPayload>;

  if (typeof u !== 'string' || !Array.isArray(s) || s.length === 0 || s.length > CURSOR_MAX_SAMPLES) return null;

  const samples: CursorSample[] = [];

  for (const item of s) {
    if (!Array.isArray(item) || item.length !== 3) return null;

    const [x, y, t] = item;

    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(t)) return null;

    // 이전 샘플보다 늦지 않은 샘플은 버린다
    if (samples.length > 0 && t <= samples[samples.length - 1]!.t) continue;

    samples.push({ x, y, t });
  }

  return { userId: u, samples };
}

/**
 * 수신한 샘플을 상태에 반영한다.
 *
 * 예측(외삽)은 하지 않는다. 도착 간격으로 속도를 추정해 앞을 그리면 지터로 패킷이 몰려 올 때
 * 속도가 폭주해 경로 밖으로 튄다 (`docs/KNOWN_ISSUES.md` 참고). 화면 위치는 항상 실제로 받은
 * 두 샘플을 잇는 선분 위에 있다.
 */
export function applyCursorSamples(
  prev: CursorState | undefined,
  incoming: CursorSample[],
  now: number,
): CursorState | undefined {
  const latest = incoming.at(-1);

  if (!latest) return prev;

  const observed = now - latest.t;
  const prevLast = prev?.samples.at(-1);

  // 처음 보는 커서이거나 발신 측 시계가 되감겼으면(새로고침 등) 새로 시작한다
  if (!prev || !prevLast || latest.t < prevLast.t) {
    return { samples: incoming, offset: observed, lastUpdate: now };
  }

  const offset = Math.min(observed, prev.offset + (now - prev.lastUpdate) * OFFSET_DRIFT);
  const fresh = incoming.filter((sample) => sample.t > prevLast.t);
  const samples = [...prev.samples];
  const firstFresh = fresh[0];

  // 멈춰 있던 시간을 한 선분으로 이으면 출발이 굼뜨다. 직전 자리에 머물러 있다가
  // 샘플 한 간격 만에 출발하도록 정지 지점을 끼워 넣는다
  if (firstFresh && firstFresh.t - prevLast.t > IDLE_GAP_MS) {
    samples.push({ x: prevLast.x, y: prevLast.y, t: firstFresh.t - CURSOR_SAMPLE_MS });
  }

  samples.push(...fresh);

  // 재생이 끝난 샘플을 걷어낸다. 재생 시각 직전 샘플 하나는 보간 시작점으로 남긴다
  const playback = now - offset - CURSOR_PLAYBACK_DELAY_MS;
  let start = 0;

  while (start < samples.length - 1 && samples[start + 1]!.t <= playback) start += 1;

  start = Math.max(start, samples.length - MAX_BUFFERED_SAMPLES);

  return { samples: samples.slice(start), offset, lastUpdate: now };
}

/** 현재 시각의 화면 위치. 재생 시각을 사이에 둔 두 샘플을 선형 보간한다(구간 경계에서 속도가 튀지 않도록 ease 를 넣지 않는다) */
export function cursorPosition(state: CursorState, now: number): Point {
  const { samples } = state;
  const first = samples[0];
  const last = samples.at(-1);

  if (!first || !last) return { x: 0, y: 0 };

  const playback = playbackTime(state, now);

  if (playback <= first.t) return { x: first.x, y: first.y };
  if (playback >= last.t) return { x: last.x, y: last.y };

  let i = 0;

  while (i < samples.length - 2 && samples[i + 1]!.t <= playback) i += 1;

  const a = samples[i]!;
  const b = samples[i + 1]!;
  const p = (playback - a.t) / (b.t - a.t);

  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p) };
}

/** 버퍼를 다 재생해 더 이상 움직일 게 없으면 true (rAF 루프 정지 판단용) */
export function isCursorSettled(state: CursorState, now: number): boolean {
  const last = state.samples.at(-1);

  return !last || playbackTime(state, now) >= last.t;
}

/**
 * 오래 갱신되지 않은 커서를 걷어낸다.
 * 바뀐 것이 없으면 입력 객체를 그대로 반환해 불필요한 갱신을 막는다.
 */
export function pruneStaleCursors(
  cursors: Record<string, CursorState>,
  now: number,
  staleMs = CURSOR_STALE_MS,
): Record<string, CursorState> {
  const next: Record<string, CursorState> = {};
  let changed = false;

  Object.entries(cursors).forEach(([userId, state]) => {
    if (now - state.lastUpdate > staleMs) {
      changed = true;

      return;
    }

    next[userId] = state;
  });

  return changed ? next : cursors;
}
