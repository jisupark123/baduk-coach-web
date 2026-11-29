/**
 * 커서 broadcast 모델.
 *
 * 커서는 유실을 허용하는 레이어다 — DB 에 저장하지 않고 Presence 로도 보내지 않는다
 * (Presence track 으로 커서를 흘리면 채널이 포화된다).
 * 색·닉네임은 페이로드에 싣지 않는다. 단일 출처는 `room_members.color` 다.
 */

/** 커서 이동. 좌표는 반상 영역 기준 정규화 실수(0~1) — 교차점으로 반올림하면 커서가 툭툭 끊긴다 */
export const CURSOR_EVENT = 'cursor';
/** 커서가 반상 밖으로 나감 */
export const CURSOR_LEAVE_EVENT = 'cursor_leave';

/** 커서 전송 간격(ms, 20Hz). Supabase Realtime 메시지 한도 대비 여유를 둔다 */
export const CURSOR_THROTTLE_MS = 50;

/** 이 시간 동안 갱신이 없으면 커서를 지운다 (탭 종료·네트워크 단절로 leave 를 못 받은 경우) */
export const CURSOR_STALE_MS = 10_000;

/**
 * 세그먼트 재생 시간의 하한·상한(ms).
 *
 * 너무 짧으면(패킷이 몰려 도착) 사실상 순간 이동처럼 보이고, 너무 길면(패킷이 끊겨 도착)
 * 다음 수신 전까지 화면이 멈춰 있는 시간이 길어진다. 발신 간격(40~50ms) 주변으로 묶어 둔다.
 */
const MIN_SEGMENT_MS = 16;
const MAX_SEGMENT_MS = 120;

export type Point = { x: number; y: number };

export type CursorPayload = Point & {
  /** 보낸 사람 user_id */
  u: string;
  /** 발신 측 performance.now()(ms). 기기마다 절대값이 다르므로 같은 발신자의 연속 패킷 간격만 쓴다 */
  t: number;
};

export type CursorLeavePayload = {
  u: string;
};

export type CursorState = {
  /** 세그먼트 시작 위치 (수신 시점의 화면 위치) */
  from: Point;
  /** 세그먼트 도착 위치 (마지막으로 수신한 좌표) */
  to: Point;
  /** 세그먼트 시작 시각 (수신 측 performance.now()) */
  startedAt: number;
  /** 세그먼트 재생 시간(ms) */
  duration: number;
  /** 마지막으로 수신한 패킷의 발신 t */
  sentAt: number;
  /** 마지막 수신 시각 (수신 측 performance.now()). stale 판정용 */
  lastUpdate: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 세그먼트 진행 중 현재 시각의 화면 위치. `from`→`to` 선형 보간(세그먼트 경계에서 속도가 튀지 않도록 ease 를 넣지 않는다) */
export function cursorPosition(state: CursorState, now: number): Point {
  if (state.duration === 0) return state.to;

  const p = clamp((now - state.startedAt) / state.duration, 0, 1);

  return { x: state.from.x + (state.to.x - state.from.x) * p, y: state.from.y + (state.to.y - state.from.y) * p };
}

/**
 * 수신한 좌표를 상태에 반영한다.
 *
 * 예전에는 "도착 간격"으로 속도를 계산해 그만큼 앞을 예측해서 그렸다. 네트워크 지터로 패킷
 * 두 개가 몇 ms 간격으로 몰려 오면 속도가 수십 배로 폭주해, 예측점이 실제 경로 밖으로 크게
 * 튀었다가 돌아오는 문제가 있었다 (도착 간격 ≠ 상대가 실제로 움직인 간격).
 *
 * 그래서 예측을 걷어내고 "발신 간격"으로 재생 시간을 정해 마지막 두 좌표를 잇는 선분을
 * 그 시간 동안 선형으로 따라가는 방식으로 바꿨다. 화면 위치는 항상 `from`→`to` 선분 위에
 * 있으므로 실제 경로 밖으로는 절대 튀지 않는다.
 */
export function applyCursorMove(prev: CursorState | undefined, point: Point, sentAt: number, now: number): CursorState {
  if (!prev) {
    return { from: point, to: point, startedAt: now, duration: 0, sentAt, lastUpdate: now };
  }

  let duration = sentAt - prev.sentAt;

  // 발신 간격이 비정상(0, 음수, NaN/Infinity)이면 도착 간격으로 대체한다
  if (!Number.isFinite(duration) || duration <= 0) duration = now - prev.lastUpdate;

  duration = clamp(duration, MIN_SEGMENT_MS, MAX_SEGMENT_MS);

  return { from: cursorPosition(prev, now), to: point, startedAt: now, duration, sentAt, lastUpdate: now };
}

/** 세그먼트를 다 재생해 더 이상 움직일 게 없으면 true (rAF 루프 정지 판단용) */
export function isCursorSettled(state: CursorState, now: number): boolean {
  return now - state.startedAt >= state.duration;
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
