/**
 * 커서 릴레이 서버가 보내는 프레임을 해석한다(클라이언트 쪽).
 *
 * 프레임 모양 · 종료 코드 · 제한값은 서버와 공유하는 계약 `@baduk-coach/contracts`(packages/contracts)에 있다. 여기에는
 * 받는 방향의 검증만 둔다 — 서버의 받는 방향 검증(`apps/server/src/frame.ts`)과 방향이 달라 각자 둔다.
 * WebSocket 텍스트 프레임 하나에 JSON 하나를 싣는다.
 */
import { RELAY_EVENT_PATTERN, type RelayServerFrame } from '@baduk-coach/contracts';

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/**
 * 서버 프레임 하나를 해석한다. 텍스트가 아니거나 형식이 틀리면 null — 예외를 던지지 않는다.
 * 모르는 `t` 도 null 이다(서버가 먼저 새 프레임을 더해도 클라이언트가 깨지지 않는다).
 * 웹은 `p` 없는 msg 를 보내지 않으므로 받을 때도 `p` 가 있어야 한다.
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
