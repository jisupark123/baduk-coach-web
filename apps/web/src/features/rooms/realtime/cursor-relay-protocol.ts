/**
 * 커서 릴레이 서버와 주고받는 와이어 프로토콜(클라이언트 쪽).
 *
 * 서버(`apps/server`)와 공유하는 계약이다. 프레임 모양 · 종료 코드 · 제한값을 여기서 바꾸면 서버도 같이 바꿔야 한다.
 * WebSocket 텍스트 프레임 하나에 JSON 하나를 싣는다.
 */

/** 클라이언트 → 서버: 연결 직후 첫 프레임. `RELAY_JOIN_TIMEOUT_MS` 안에 보내야 한다 */
export type RelayJoinFrame = { t: 'join'; room: string; token: string };
/** 클라이언트 → 서버: ready 이후의 메시지. 같은 방의 다른 연결에 그대로 전달된다 */
export type RelayClientMsgFrame = { t: 'msg'; e: string; p: unknown };
/** 클라이언트 → 서버: 생존 확인. 서버는 즉시 `pong` 으로 답한다 */
export type RelayPingFrame = { t: 'ping' };

export type RelayClientFrame = RelayJoinFrame | RelayClientMsgFrame | RelayPingFrame;

/** 서버 → 클라이언트: 인증 · 멤버 확인 통과. `peers` 는 같은 방에 릴레이로 붙은 **다른 사용자** id(자신 제외, 중복 제거) */
export type RelayReadyFrame = { t: 'ready'; peers: string[] };
/** 서버 → 클라이언트: 방의 릴레이 접속 구성이 바뀜. `ids` 의 정의는 `ready.peers` 와 같다 */
export type RelayPeersFrame = { t: 'peers'; ids: string[] };
/** 서버 → 클라이언트: 같은 방의 다른 연결이 보낸 메시지. 내가 보낸 것은 되돌아오지 않는다 */
export type RelayServerMsgFrame = { t: 'msg'; e: string; p: unknown };
export type RelayPongFrame = { t: 'pong' };

export type RelayServerFrame = RelayReadyFrame | RelayPeersFrame | RelayServerMsgFrame | RelayPongFrame;

/** 서버가 연결을 닫을 때 쓰는 종료 코드 */
export const RELAY_CLOSE_CODE = {
  /** 서버 종료 중. 다시 연결한다 */
  GOING_AWAY: 1001,
  /** 프레임이 크기 제한(msg 는 `RELAY_MAX_MSG_FRAME_BYTES`, 그 밖은 `RELAY_MAX_FRAME_BYTES`)을 넘었다 */
  MESSAGE_TOO_BIG: 1009,
  /** 일시적으로 확인할 수 없다. 다시 시도한다 */
  TRY_AGAIN_LATER: 1013,
  /** 프로토콜 위반 */
  PROTOCOL_ERROR: 4400,
  /** 인증 실패 · 토큰 만료. 세션을 새로 읽어 다시 연결한다 */
  UNAUTHORIZED: 4401,
  /** 방 멤버가 아니다. 오래 기다렸다 다시 시도한다 */
  FORBIDDEN: 4403,
  /** join 을 제시간에 보내지 않았다 */
  JOIN_TIMEOUT: 4408,
  /** 연결 수 초과 */
  TOO_MANY_CONNECTIONS: 4429,
} as const;

/** 프레임 하나의 최대 크기(바이트). join 처럼 토큰이 실리는 프레임도 이 안에 들어야 한다. 넘으면 서버가 1009 로 닫는다 */
export const RELAY_MAX_FRAME_BYTES = 8192;

/** msg 프레임의 최대 크기(바이트). 넘으면 서버가 1009 로 닫는다 */
export const RELAY_MAX_MSG_FRAME_BYTES = 2048;

/** 연결당 초당 메시지 상한. 넘는 것은 서버가 조용히 버린다 */
export const RELAY_MAX_MESSAGES_PER_SECOND = 80;

/** 연결 후 join 프레임을 보내야 하는 시간(ms). 넘으면 서버가 4408 로 닫는다 */
export const RELAY_JOIN_TIMEOUT_MS = 5000;

/** `msg` 프레임의 이벤트 이름 형식 */
export const RELAY_EVENT_PATTERN = /^[a-z_]{1,32}$/;

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * 서버 프레임 하나를 해석한다. 텍스트가 아니거나 형식이 틀리면 null — 예외를 던지지 않는다.
 * 모르는 `t` 도 null 이다(서버가 먼저 새 프레임을 더해도 클라이언트가 깨지지 않는다).
 */
export function parseRelayServerFrame(data: unknown): RelayServerFrame | null {
  if (typeof data !== 'string') return null;

  let frame: unknown;

  try {
    frame = JSON.parse(data);
  } catch {
    return null;
  }

  if (typeof frame !== 'object' || frame === null || Array.isArray(frame)) return null;

  const record = frame as Record<string, unknown>;

  switch (record.t) {
    case 'ready':
      return isStringArray(record.peers) ? { t: 'ready', peers: record.peers } : null;
    case 'peers':
      return isStringArray(record.ids) ? { t: 'peers', ids: record.ids } : null;
    case 'msg':
      return typeof record.e === 'string' && RELAY_EVENT_PATTERN.test(record.e) && 'p' in record
        ? { t: 'msg', e: record.e, p: record.p }
        : null;
    case 'pong':
      return { t: 'pong' };
    default:
      return null;
  }
}
