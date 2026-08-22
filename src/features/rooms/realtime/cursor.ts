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

/** 커서 전송 간격(ms). Supabase 클라이언트의 eventsPerSecond: 40 과 맞춘다 */
export const CURSOR_THROTTLE_MS = 40;

/** 이 시간 동안 갱신이 없으면 커서를 지운다 (탭 종료·네트워크 단절로 leave 를 못 받은 경우) */
export const CURSOR_STALE_MS = 10_000;

/** 다음 수신까지의 공백을 메우는 예측 시간(초). 클수록 앞서 나가고 튄다 */
const PREDICT_SEC = 0.05;
/** 프레임마다 목표점으로 다가가는 비율. 클수록 반응이 빠르고 거칠다 */
const EASE = 0.18;
/** 이보다 가까우면 도착한 것으로 보고 상태를 그대로 둔다 (불필요한 리렌더 차단) */
const SETTLED = 0.0002;

export type Point = { x: number; y: number };

export type CursorPayload = Point & {
  /** 보낸 사람 user_id */
  u: string;
};

export type CursorLeavePayload = {
  u: string;
};

export type CursorState = {
  /** 화면에 실제로 그리는 위치 (보간 중) */
  current: Point;
  /** 마지막으로 수신한 위치 */
  target: Point;
  /** 초당 이동량. 수신 간격이 들쭉날쭉해도 이 값으로 앞을 메운다 */
  velocity: Point;
  /** 마지막 수신 시각 (수신 측 performance.now()) */
  lastUpdate: number;
};

/**
 * 수신한 좌표를 상태에 반영한다.
 *
 * 속도는 **보낸 쪽 타임스탬프가 아니라 수신 시각**으로 계산한다.
 * 기기 간 시계는 맞지 않으므로 발신 시각으로 dt 를 구하면 속도가 엉뚱하게 튄다.
 */
export function applyCursorMove(prev: CursorState | undefined, point: Point, now: number): CursorState {
  if (!prev) {
    return { current: point, target: point, velocity: { x: 0, y: 0 }, lastUpdate: now };
  }

  const dt = (now - prev.lastUpdate) / 1000;
  const velocity = dt > 0 ? { x: (point.x - prev.target.x) / dt, y: (point.y - prev.target.y) / dt } : prev.velocity;

  return { current: prev.current, target: point, velocity, lastUpdate: now };
}

/** 한 프레임 보간. 이미 도착했으면 같은 객체를 그대로 돌려준다 */
export function stepCursor(state: CursorState): CursorState {
  const predicted = {
    x: state.target.x + state.velocity.x * PREDICT_SEC,
    y: state.target.y + state.velocity.y * PREDICT_SEC,
  };
  const dx = predicted.x - state.current.x;
  const dy = predicted.y - state.current.y;

  if (Math.abs(dx) < SETTLED && Math.abs(dy) < SETTLED) return state;

  return { ...state, current: { x: state.current.x + dx * EASE, y: state.current.y + dy * EASE } };
}

/**
 * 전체 커서를 한 프레임 진행시키고 오래된 것을 걷어낸다.
 * 바뀐 것이 없으면 입력 객체를 그대로 반환해 리렌더를 막는다.
 */
export function stepCursors(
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

    const stepped = stepCursor(state);

    if (stepped !== state) changed = true;
    next[userId] = stepped;
  });

  return changed ? next : cursors;
}
