/**
 * 커서 릴레이 와이어 프로토콜 — 서버와 웹이 같은 값으로 지켜야 하는 상수. 프레임 모양은 같은 폴더의 frames.ts 에 있다.
 *
 * 서버만 쓰는 운영 한도(방당 연결 수 등)는 서버(apps/server/src/limits.ts)에 둔다.
 */

/** WebSocket 업그레이드를 받는 경로 */
export const RELAY_PATH = '/cursor';

/** 서버가 연결을 닫을 때 쓰는 종료 코드 */
export const RELAY_CLOSE_CODE = {
  /** 서버 종료 중(재배포 등). 잠시 뒤 다시 연결한다 */
  GOING_AWAY: 1001,
  /** 프레임이 크기 제한(msg 는 RELAY_MAX_MSG_FRAME_BYTES, 그 밖은 RELAY_MAX_FRAME_BYTES)을 넘었다 */
  MESSAGE_TOO_BIG: 1009,
  /** 일시적으로 확인할 수 없다(Supabase 장애 등). 나중에 다시 시도한다 */
  TRY_AGAIN_LATER: 1013,
  /** 프로토콜 위반(형식 오류, ready 전 msg, 바이너리 프레임 등) */
  PROTOCOL_ERROR: 4400,
  /** 인증 실패·토큰 만료. 새 토큰으로 다시 연결한다 */
  UNAUTHORIZED: 4401,
  /** 방 멤버가 아니다. 오래 기다렸다 다시 시도한다 */
  FORBIDDEN: 4403,
  /** join 이 RELAY_JOIN_TIMEOUT_MS 안에 오지 않았다 */
  JOIN_TIMEOUT: 4408,
  /** 연결 수 초과(서버 전체, 방당, 방 안의 같은 사용자) */
  TOO_MANY_CONNECTIONS: 4429,
} as const;

export type RelayCloseCode = (typeof RELAY_CLOSE_CODE)[keyof typeof RELAY_CLOSE_CODE];

/**
 * 프레임 하나의 최대 크기(바이트). 모든 프레임에 걸린다. 넘으면 서버가 1009 로 닫는다.
 * join 에는 Supabase access token 이 실리는데, 소셜 로그인 사용자의 토큰은 user_metadata(이름·아바타 URL 등) 때문에
 * 1.5KB 를 넘기 쉽다. 그래서 msg 상한보다 넉넉히 둔다.
 */
export const RELAY_MAX_FRAME_BYTES = 8192;

/** msg 프레임의 최대 크기(바이트). 넘으면 서버가 1009 로 닫는다. 커서 메시지는 수백 바이트다 */
export const RELAY_MAX_MSG_FRAME_BYTES = 2048;

/** 연결 후 join 이 와야 하는 시간(ms). 넘으면 서버가 4408 로 닫는다 */
export const RELAY_JOIN_TIMEOUT_MS = 5000;

/** msg 이벤트 이름 형식. 맞지 않으면 서버가 4400 으로 닫는다 */
export const RELAY_EVENT_PATTERN = /^[a-z_]{1,32}$/;

/** 연결당 msg 레이트 리밋 — 초당 보충량. 넘는 msg 는 서버가 조용히 버린다(연결은 유지) */
export const RELAY_MSG_RATE_PER_SECOND = 80;

/** 연결당 msg 레이트 리밋 — 버킷 크기(한 번에 몰아 보낼 수 있는 최대 건수) */
export const RELAY_MSG_BURST = 80;
