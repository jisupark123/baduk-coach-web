/**
 * 커서 릴레이 와이어 프로토콜 — 서버와 웹이 공유하는 계약(타입·상수)의 정본.
 *
 * 웹이 타입 참조용으로 이 파일을 볼 수 있으므로 import 를 두지 않는다(Node 전용 API·의존성 없음, 순수 타입·상수만).
 * 동작 설명은 apps/server/docs/CURSOR_RELAY.md.
 *
 * - WebSocket, 경로 `/cursor`, 텍스트 프레임 하나에 JSON 객체 하나.
 * - 연결 후 첫 프레임은 `join`(JOIN_TIMEOUT_MS 안에). 서버가 인증·방 멤버 확인을 통과시키면 `ready`를 보낸다.
 * - `ready` 이후 `msg`는 같은 방의 다른 연결(보낸 연결 제외)에 그대로 전달된다. 서버는 `p`를 해석하지 않는다.
 */

/** WebSocket 업그레이드를 받는 경로 */
export const CURSOR_PATH = '/cursor';

/** 연결을 닫을 때 쓰는 종료 코드 */
export const CLOSE_CODE = {
  /** 서버 종료 중(재배포 등). 잠시 뒤 다시 연결한다 */
  GOING_AWAY: 1001,
  /** 프레임이 크기 제한(msg 는 MAX_MSG_FRAME_BYTES, 그 밖은 MAX_FRAME_BYTES)을 넘었다 */
  MESSAGE_TOO_BIG: 1009,
  /** 일시적으로 확인할 수 없다(Supabase 장애 등). 나중에 다시 시도한다 */
  TRY_AGAIN_LATER: 1013,
  /** 프로토콜 위반(형식 오류, ready 전 msg, 바이너리 프레임 등) */
  PROTOCOL_ERROR: 4400,
  /** 인증 실패·토큰 만료. 새 토큰으로 다시 연결한다 */
  UNAUTHORIZED: 4401,
  /** 방 멤버가 아니다 */
  FORBIDDEN: 4403,
  /** join 이 JOIN_TIMEOUT_MS 안에 오지 않았다 */
  JOIN_TIMEOUT: 4408,
  /** 연결 수 초과(서버 전체, 방당, 방 안의 같은 사용자) */
  TOO_MANY_CONNECTIONS: 4429,
} as const;

export type CloseCode = (typeof CLOSE_CODE)[keyof typeof CLOSE_CODE];

/**
 * 프레임 하나의 최대 크기(바이트). 모든 프레임에 걸린다. 넘으면 서버가 1009 로 닫는다.
 * join 에는 Supabase access token 이 실리는데, 소셜 로그인 사용자의 토큰은 user_metadata(이름·아바타 URL 등) 때문에
 * 1.5KB 를 넘기 쉽다. 그래서 msg 상한보다 넉넉히 둔다.
 */
export const MAX_FRAME_BYTES = 8192;

/** msg 프레임의 최대 크기(바이트). 넘으면 서버가 1009 로 닫는다. 커서 메시지는 수백 바이트다 */
export const MAX_MSG_FRAME_BYTES = 2048;

/** 연결 후 join 이 와야 하는 시간(ms) */
export const JOIN_TIMEOUT_MS = 5000;

/** msg 이벤트 이름 형식 */
export const EVENT_NAME_PATTERN = /^[a-z_]{1,32}$/;

/** 연결당 msg 레이트 리밋 — 초당 보충량. 넘는 msg 는 조용히 버린다(연결은 유지) */
export const MSG_RATE_PER_SECOND = 80;

/** 연결당 msg 레이트 리밋 — 버킷 크기(한 번에 몰아 보낼 수 있는 최대 건수) */
export const MSG_BURST = 80;

/** 방 하나의 최대 연결 수 */
export const MAX_CONNECTIONS_PER_ROOM = 16;

/** 방 안에서 같은 사용자의 최대 연결 수 */
export const MAX_CONNECTIONS_PER_USER_IN_ROOM = 4;

/** 수신자의 송신 대기 바이트가 이 값을 넘으면 그 수신자에게는 msg 를 건너뛴다(느린 수신자) */
export const SLOW_RECEIVER_BUFFERED_BYTES = 64 * 1024;

// ---------------------------------------------------------------------------
// 클라이언트 → 서버
// ---------------------------------------------------------------------------

/** 연결 후 첫 프레임. room 은 방 UUID, token 은 Supabase access token */
export interface JoinFrame {
  t: 'join';
  room: string;
  token: string;
}

/** ready 이후 같은 방의 다른 연결에 전달할 메시지. p 는 임의 JSON(서버는 해석하지 않는다) */
export interface MsgFrame<P = unknown> {
  t: 'msg';
  e: string;
  p?: P;
}

/** 생존 확인. 서버는 즉시 pong 으로 답한다 */
export interface PingFrame {
  t: 'ping';
}

export type ClientFrame = JoinFrame | MsgFrame | PingFrame;

// ---------------------------------------------------------------------------
// 서버 → 클라이언트
// ---------------------------------------------------------------------------

/** 인증·멤버 확인 통과. peers 는 같은 방에 붙어 있는 다른 사용자의 user id(중복 제거, 받는 사람 자신 제외) */
export interface ReadyFrame {
  t: 'ready';
  peers: string[];
}

/** 방의 접속 구성이 바뀌어 받는 사람의 peers 목록이 달라졌다. ids 의 정의는 ReadyFrame.peers 와 같다 */
export interface PeersFrame {
  t: 'peers';
  ids: string[];
}

export interface PongFrame {
  t: 'pong';
}

/** 서버가 보내는 msg 는 다른 연결이 보낸 MsgFrame 그대로다 */
export type ServerFrame = ReadyFrame | PeersFrame | PongFrame | MsgFrame;
