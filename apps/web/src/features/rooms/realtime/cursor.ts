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
 *
 * 재생 지연은 고정값이 아니다. 패킷이 버퍼가 바닥난 뒤에야 도착하면 그만큼 지연을 늘리고
 * (`CURSOR_MAX_PLAYBACK_DELAY_MS` 까지), 네트워크가 나아지면 천천히 기본값으로 되돌린다.
 */

/** 커서 이동. 좌표는 반상 영역 기준 정규화 실수(0~1) — 교차점으로 반올림하면 커서가 툭툭 끊긴다 */
export const CURSOR_EVENT = 'cursor';
/** 커서가 반상 밖으로 나감 */
export const CURSOR_LEAVE_EVENT = 'cursor_leave';

/** 커서 전송 품질 단계. 높을수록 즉각적이고 Realtime 메시지를 많이 쓴다 */
export type CursorQuality = 'high' | 'mid' | 'low';

type CursorQualityPreset = {
  /** 전송 간격(ms) */
  throttleMs: number;
  /** 패킷 하나에 싣는 샘플 수 상한. 전송 간격 동안 쌓이는 샘플 수(`throttleMs / CURSOR_SAMPLE_MS`)보다 작으면 궤적이 잘린다 */
  maxSamples: number;
  /** 기본 재생 지연(ms). 전송 간격 + 네트워크 지터 여유 */
  playbackDelayMs: number;
};

/**
 * 품질 단계별 설정. 세 값은 서로 맞물려 있어 따로 바꾸지 않고 단계로 묶어 둔다.
 *
 * 샘플을 시각과 함께 묶어 보내므로 전송 간격을 늘려도 궤적은 그대로이고 재생 지연만 그만큼 늘어난다.
 */
const CURSOR_QUALITY_PRESETS: Record<CursorQuality, CursorQualityPreset> = {
  /** 약 30Hz */
  high: { throttleMs: 33, maxSamples: 4, playbackDelayMs: 50 },
  /** 약 15Hz */
  mid: { throttleMs: 66, maxSamples: 5, playbackDelayMs: 85 },
  /** 약 10Hz */
  low: { throttleMs: 100, maxSamples: 7, playbackDelayMs: 120 },
};

/** 현재 품질 단계. 전송 주기를 바꿀 때는 이 값만 바꾼다. Supabase Realtime 메시지 한도 대비 여유를 둔다 */
export const CURSOR_QUALITY: CursorQuality = 'high';

/** 커서 전송 간격(ms) */
export const CURSOR_THROTTLE_MS = CURSOR_QUALITY_PRESETS[CURSOR_QUALITY].throttleMs;

/** 샘플 간격(ms, 약 60Hz). 전송 한 번에 `CURSOR_THROTTLE_MS / CURSOR_SAMPLE_MS` 개 안팎의 샘플이 실린다 */
export const CURSOR_SAMPLE_MS = 16;

/** 패킷 하나에 싣는 샘플 수 상한 */
export const CURSOR_MAX_SAMPLES = CURSOR_QUALITY_PRESETS[CURSOR_QUALITY].maxSamples;

/**
 * 받는 패킷의 샘플 수 상한. 수신 측 검증에 쓴다.
 *
 * 내 단계가 아니라 모든 단계의 최댓값이다 — 배포 중에는 단계가 다른 클라이언트가 같은 방에 섞일 수 있고,
 * 내 단계 기준으로 검증하면 더 낮은 단계에서 온 패킷을 통째로 버린다.
 */
export const CURSOR_MAX_RECEIVED_SAMPLES = Math.max(
  ...Object.values(CURSOR_QUALITY_PRESETS).map((preset) => preset.maxSamples),
);

/**
 * 기본 재생 지연(ms). 전송 간격 + 네트워크 지터 여유. 재생 지연은 이 아래로 내려가지 않는다.
 *
 * 짧을수록 즉각적이지만 다음 패킷이 늦을 때 버퍼가 바닥나 커서가 잠깐 멈춘다.
 * 바닥나도 마지막 좌표에서 멈출 뿐 경로 밖으로 튀지는 않는다(외삽하지 않는다).
 */
export const CURSOR_PLAYBACK_DELAY_MS = CURSOR_QUALITY_PRESETS[CURSOR_QUALITY].playbackDelayMs;

/** 재생 지연 상한(ms). 네트워크가 아무리 나빠도 커서를 이보다 늦게 그리지 않는다 — 그 이상은 멈칫거림을 감수한다 */
export const CURSOR_MAX_PLAYBACK_DELAY_MS = 200;

/** 버퍼가 바닥나지 않는 최소 지연 위에 얹는 여유(ms). 같은 만큼 늦는 패킷이 또 와도 멈추지 않게 한다 */
const DELAY_HEADROOM_MS = 10;

/**
 * 재생 지연을 목표까지 올리는 속도(ms/ms). 그동안 재생이 0.9배속으로 느려질 뿐 뒤로 가지 않는다.
 * 한 번에 올리면 재생 시각이 되감겨 커서가 지나온 길을 거슬러 간다.
 */
const DELAY_ATTACK = 0.1;

/** 목표 지연을 기본값으로 되돌리는 속도(ms/ms). 지터가 사라진 뒤 초당 10ms 씩 줄어든다 */
const DELAY_RELEASE = 0.01;

/** 이 시간 동안 갱신이 없으면 커서를 지운다 (탭 종료·네트워크 단절로 leave 를 못 받은 경우) */
export const CURSOR_STALE_MS = 10_000;

/** 연속 샘플 간격이 이보다 길면 "멈춰 있다가 다시 출발"로 본다. 움직이는 동안의 샘플 간격은 전송 간격과 무관하게 `CURSOR_SAMPLE_MS` 안팎이다 */
const IDLE_GAP_MS = CURSOR_SAMPLE_MS * 6;

/**
 * 새 패킷의 첫 샘플이 직전 샘플과 이 간격 안이면 "끊김 없이 움직이는 중"으로 본다.
 * 이때만 버퍼 여유를 잰다 — 사용자가 실제로 멈췄던 시간을 네트워크 지연으로 오해하지 않는다.
 */
const CONTINUOUS_GAP_MS = CURSOR_SAMPLE_MS * 3;

/**
 * 시계 오프셋 추정치가 관측 없이 올라갈 수 있는 속도(ms/ms).
 * 오프셋은 관측 최솟값이라 네트워크 지연이 영구히 늘면 너무 낮게 고정된다 — 천천히 끌어올려 다시 맞춘다.
 */
const OFFSET_DRIFT = 0.01;

/**
 * 새 패킷의 마지막 샘플이 이미 받은 마지막 샘플보다 이를 때, 이 폭(ms) 이하면 "순서가 뒤바뀌어 늦게 온 패킷"으로 보고
 * 버리고, 넘으면 "발신 측 시계가 되감겼다(새로고침 등)"로 보고 새로 시작한다.
 *
 * 커서 통로가 바뀌는 순간(릴레이 ↔ Supabase, `cursor-failover.ts`)에는 통로마다 지연이 달라 먼저 보낸 패킷이 나중에
 * 도착한다. 그 차이는 두 통로의 지연 차(수십~수백 ms)라 1초면 넉넉하다. 새로고침은 새 페이지의 `performance.now()` 가
 * 0 부터 다시 시작하므로 보통 이보다 훨씬 크게 되감긴다.
 *
 * 트레이드오프: 새로고침 직후 새 시계가 이전 마지막 샘플보다 이 폭 이내로만 작으면(페이지를 연 지 1초 안에 새로고침한
 * 경우 등) 새 시계가 이전 마지막 샘플을 따라잡을 때까지 그 커서의 갱신이 무시된다. 최대 이 폭만큼이고 그 뒤로는 정상이다.
 */
const CURSOR_REORDER_TOLERANCE_MS = 1000;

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
  /** 마지막 수신 시각 (수신 측 performance.now()). stale 판정 + 재생 지연 변화의 기준 시각 */
  lastUpdate: number;
  /** `lastUpdate` 시점의 재생 지연(ms). 이후로는 `delayTarget` 까지 서서히 오른다 (`playbackDelay`) */
  delay: number;
  /** 재생 지연 목표(ms). 최근에 버퍼가 바닥나지 않으려면 필요했던 지연 + 여유 */
  delayTarget: number;
};

function lerp(a: number, b: number, p: number): number {
  return a + (b - a) * p;
}

/** 현재 시각의 재생 지연(ms). 마지막 수신 시점의 값에서 목표까지 `DELAY_ATTACK` 속도로 오른다 */
export function playbackDelay(
  { delay, delayTarget, lastUpdate }: Pick<CursorState, 'delay' | 'delayTarget' | 'lastUpdate'>,
  now: number,
): number {
  return Math.min(delayTarget, delay + Math.max(0, now - lastUpdate) * DELAY_ATTACK);
}

/** 지금 화면에 그려야 할 발신 측 시각 */
function playbackTime(
  state: Pick<CursorState, 'offset' | 'delay' | 'delayTarget' | 'lastUpdate'>,
  now: number,
): number {
  return now - state.offset - playbackDelay(state, now);
}

/**
 * 내 커서를 받을 사람이 있는지. 접속자가 나뿐이면(또는 Presence 가 아직 동기화되지 않았으면) false.
 *
 * Broadcast 는 받는 사람이 없어도 보낸 1건이 메시지로 계산된다 — 혼자 있는 방에서 보낼 때마다 1건씩 버리지 않는다.
 */
export function hasCursorAudience(onlineIds: ReadonlySet<string>, meId: string): boolean {
  return onlineIds.size > (onlineIds.has(meId) ? 1 : 0);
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

  if (typeof u !== 'string' || !Array.isArray(s) || s.length === 0 || s.length > CURSOR_MAX_RECEIVED_SAMPLES)
    return null;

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

  // 순서가 뒤바뀌어 늦게 온 옛 패킷은 버린다. 반영하면 커서가 지나온 자리로 되돌아간다.
  // 오프셋 · 지연 · 수신 시각도 건드리지 않는다 — 늦게 온 패킷의 관측값은 이 발신자의 지연을 대표하지 않는다
  if (prev && prevLast && latest.t < prevLast.t && prevLast.t - latest.t <= CURSOR_REORDER_TOLERANCE_MS) return prev;

  // 처음 보는 커서이거나 발신 측 시계가 되감겼으면(새로고침 등) 새로 시작한다
  if (!prev || !prevLast || latest.t < prevLast.t) {
    return {
      samples: incoming,
      offset: observed,
      lastUpdate: now,
      delay: CURSOR_PLAYBACK_DELAY_MS,
      delayTarget: CURSOR_PLAYBACK_DELAY_MS,
    };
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

  let delay = playbackDelay(prev, now);
  // 지터가 사라지면 목표를 기본값 쪽으로 천천히 되돌린다
  let delayTarget = Math.max(CURSOR_PLAYBACK_DELAY_MS, prev.delayTarget - (now - prev.lastUpdate) * DELAY_RELEASE);

  if (firstFresh && firstFresh.t - prevLast.t <= CONTINUOUS_GAP_MS) {
    // 이 패킷이 도착하는 순간 재생이 직전 샘플에 막 닿으려면 필요했던 지연
    const required = now - offset - prevLast.t;

    // 버퍼가 이미 바닥났다 — 화면은 직전 샘플 자리에 멈춰 있다. 재생 시각을 그 자리로 맞추면
    // 밀린 구간을 건너뛰지 않고 멈춘 자리에서 그대로 이어서 움직인다
    if (required > delay) delay = Math.min(required, CURSOR_MAX_PLAYBACK_DELAY_MS);

    delayTarget = Math.max(delayTarget, Math.min(required + DELAY_HEADROOM_MS, CURSOR_MAX_PLAYBACK_DELAY_MS));
  }

  delay = Math.min(delay, delayTarget);

  // 재생이 끝난 샘플을 걷어낸다. 재생 시각 직전 샘플 하나는 보간 시작점으로 남긴다
  const playback = playbackTime({ offset, delay, delayTarget, lastUpdate: now }, now);
  let start = 0;

  while (start < samples.length - 1 && samples[start + 1]!.t <= playback) start += 1;

  start = Math.max(start, samples.length - MAX_BUFFERED_SAMPLES);

  return { samples: samples.slice(start), offset, lastUpdate: now, delay, delayTarget };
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
 * 걷어낼 커서(오래 갱신되지 않은 커서)의 userId 목록.
 * 정리 타이머가 매 주기 부르므로 새 컬렉션을 만들지 않는다 — 빈 목록이면 바뀐 것이 없으니 아무것도 갱신하지 않는다.
 */
export function findStaleCursors(
  cursors: ReadonlyMap<string, CursorState>,
  now: number,
  staleMs = CURSOR_STALE_MS,
): string[] {
  const stale: string[] = [];

  cursors.forEach((state, userId) => {
    if (now - state.lastUpdate > staleMs) stale.push(userId);
  });

  return stale;
}
