/**
 * 클라이언트 프레임 파싱·검증과 서버 프레임 직렬화(순수 함수, I/O 없음).
 *
 * msg 는 검증만 하고 다시 직렬화하지 않는다 — 릴레이는 받은 프레임 바이트를 그대로 전달한다(relay.ts).
 * 그래서 여기서는 전달해도 되는지(형식·이벤트 이름)만 판단한다.
 */
import { RELAY_EVENT_PATTERN, type RelayPeersFrame, type RelayReadyFrame } from '@baduk-coach/contracts';

/** RFC 4122 형식 UUID(버전 무관). URL 에 넣기 전에 이것으로 걸러 쿼리 인젝션을 막는다 */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ParsedFrame =
  | { kind: 'join'; room: string; token: string }
  | { kind: 'msg' }
  | { kind: 'ping' }
  | { kind: 'invalid'; reason: string };

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * 텍스트 프레임 하나를 해석한다. 형식에 맞지 않으면 invalid(→ 4400).
 * join 의 room 은 소문자로 정규화한다(같은 방을 대소문자만 다르게 적어도 한 방으로 묶이게).
 */
export function parseClientFrame(text: string): ParsedFrame {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    return { kind: 'invalid', reason: 'json' };
  }

  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return { kind: 'invalid', reason: 'not_object' };

  const frame = value as Record<string, unknown>;

  switch (frame.t) {
    case 'msg':
      if (typeof frame.e !== 'string' || !RELAY_EVENT_PATTERN.test(frame.e))
        return { kind: 'invalid', reason: 'event' };

      return { kind: 'msg' };
    case 'ping':
      return { kind: 'ping' };
    case 'join': {
      const { room, token } = frame;

      if (typeof room !== 'string' || !isUuid(room)) return { kind: 'invalid', reason: 'room' };
      if (typeof token !== 'string' || token.length === 0) return { kind: 'invalid', reason: 'token' };

      return { kind: 'join', room: room.toLowerCase(), token };
    }
    default:
      return { kind: 'invalid', reason: 'type' };
  }
}

export function readyFrame(peers: string[]): string {
  return JSON.stringify({ t: 'ready', peers } satisfies RelayReadyFrame);
}

export function peersFrame(ids: string[]): string {
  return JSON.stringify({ t: 'peers', ids } satisfies RelayPeersFrame);
}

/** pong 은 내용이 늘 같아 미리 만들어 둔다 */
export const PONG_FRAME = '{"t":"pong"}';
