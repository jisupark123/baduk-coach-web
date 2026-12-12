/**
 * 서버만 쓰는 운영 한도. 넘으면 서버가 계약의 종료 코드(4429 등)로 닫거나 건너뛴다.
 * 서버와 웹이 함께 지키는 와이어 프로토콜(프레임 모양·종료 코드·크기 제한 등)은 `@baduk-coach/contracts`(packages/contracts)에 있다.
 */

/** 방 하나의 최대 연결 수 */
export const MAX_CONNECTIONS_PER_ROOM = 16;

/** 방 안에서 같은 사용자의 최대 연결 수 */
export const MAX_CONNECTIONS_PER_USER_IN_ROOM = 4;

/** 수신자의 송신 대기 바이트가 이 값을 넘으면 그 수신자에게는 msg 를 건너뛴다(느린 수신자) */
export const SLOW_RECEIVER_BUFFERED_BYTES = 64 * 1024;
