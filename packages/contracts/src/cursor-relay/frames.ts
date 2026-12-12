/**
 * 커서 릴레이 와이어 프로토콜 — 프레임 모양(타입). 값(종료 코드·제한값 등)은 같은 폴더의 rules.ts 에 있다.
 *
 * - WebSocket, 경로 `RELAY_PATH`(`/cursor`), 텍스트 프레임 하나에 JSON 객체 하나.
 * - 연결 후 첫 프레임은 `join`(`RELAY_JOIN_TIMEOUT_MS` 안에). 서버가 인증·방 멤버 확인을 통과시키면 `ready`를 보낸다.
 * - `ready` 이후 `msg`는 같은 방의 다른 연결(보낸 연결 제외)에 그대로 전달된다. 서버는 `p`를 해석하지 않는다.
 *
 * 동작 설명은 apps/server/docs/CURSOR_RELAY.md(서버), apps/web/src/features/rooms/realtime/CURSOR_TRANSPORT.md(웹).
 */

// ---------------------------------------------------------------------------
// 클라이언트 → 서버
// ---------------------------------------------------------------------------

/** 연결 후 첫 프레임. room 은 방 UUID, token 은 Supabase access token */
export interface RelayJoinFrame {
  t: 'join';
  room: string;
  token: string;
}

/**
 * ready 이후 같은 방의 다른 연결에 전달할 메시지. 서버가 보내는 msg 도 다른 연결이 보낸 이 프레임 그대로다(바이트 단위로 같다).
 * p 는 임의 JSON 이고 서버는 해석하지 않는다. 없어도 된다.
 */
export interface RelayMsgFrame<P = unknown> {
  t: 'msg';
  e: string;
  p?: P;
}

/** 생존 확인. 서버는 즉시 pong 으로 답한다(join 전에도) */
export interface RelayPingFrame {
  t: 'ping';
}

export type RelayClientFrame = RelayJoinFrame | RelayMsgFrame | RelayPingFrame;

// ---------------------------------------------------------------------------
// 서버 → 클라이언트
// ---------------------------------------------------------------------------

/** 인증·멤버 확인 통과. peers 는 같은 방에 붙어 있는 다른 사용자의 user id(중복 제거, 받는 사람 자신 제외) */
export interface RelayReadyFrame {
  t: 'ready';
  peers: string[];
}

/** 방의 접속 구성이 바뀌어 받는 사람의 peers 목록이 달라졌다. ids 의 정의는 RelayReadyFrame.peers 와 같다 */
export interface RelayPeersFrame {
  t: 'peers';
  ids: string[];
}

export interface RelayPongFrame {
  t: 'pong';
}

export type RelayServerFrame = RelayReadyFrame | RelayPeersFrame | RelayPongFrame | RelayMsgFrame;
