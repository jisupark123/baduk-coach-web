/**
 * Supabase 로 "누구인지·방 멤버인지"를 확인한다. 서버에 비밀 키를 두지 않고, 공개 키(publishable)와 **사용자의 토큰**으로만 부른다.
 *
 * - 누구인지: `GET /auth/v1/user` → 200 이면 응답의 id 가 user id. 401·403 이면 인증 실패.
 * - 멤버인지: `GET /rest/v1/room_members?select=user_id&room_id=eq.<room>&user_id=eq.<uid>&limit=1` 를 같은 토큰으로 부른다.
 *   RLS("멤버 목록 조회", supabase/migrations/20260821154655_rooms_members_invites.sql)가 방 멤버에게만 그 방의 멤버 행을
 *   보여 주므로, 행이 오면 멤버다. 401·403 이면 인증 실패(토큰 만료 등).
 * - 네트워크 오류·타임아웃·5xx·예상 밖 응답은 unavailable — 판단은 호출자가 한다(새 join 은 거절, 재확인은 연결 유지).
 *
 * 토큰은 헤더로만 보내고 결과·오류 설명(detail)에 넣지 않는다(로그로 나간다).
 */
import { isUuid } from '@/frame';

export type UserResult =
  | { kind: 'ok'; userId: string }
  | { kind: 'unauthorized' }
  | { kind: 'unavailable'; detail: string };

export type MembershipResult =
  | { kind: 'member' }
  | { kind: 'not_member' }
  | { kind: 'unauthorized' }
  | { kind: 'unavailable'; detail: string };

/** 릴레이가 쓰는 인증·멤버 확인 창구. 테스트에서는 가짜 Supabase HTTP 서버를 가리키게 해 쓴다 */
export interface AuthGateway {
  getUser(token: string): Promise<UserResult>;
  checkMembership(token: string, roomId: string, userId: string): Promise<MembershipResult>;
}

export interface SupabaseGatewayOptions {
  /** 끝 슬래시 없는 Supabase URL */
  supabaseUrl: string;
  publishableKey: string;
  /** 호출 하나의 제한 시간(본문 읽기 포함) */
  timeoutMs?: number;
}

type Outcome = { kind: 'ok'; body: unknown } | { kind: 'unauthorized' } | { kind: 'unavailable'; detail: string };

function describeError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return 'timeout';

    const { cause } = error as { cause?: { code?: unknown } };

    return typeof cause?.code === 'string' ? `${error.message} (${cause.code})` : error.message;
  }

  return String(error);
}

export function createSupabaseGateway({
  supabaseUrl,
  publishableKey,
  timeoutMs = 5000,
}: SupabaseGatewayOptions): AuthGateway {
  async function get(path: string, token: string): Promise<Outcome> {
    try {
      const response = await fetch(`${supabaseUrl}${path}`, {
        headers: { apikey: publishableKey, Authorization: `Bearer ${token}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (response.status === 401 || response.status === 403) {
        await response.body?.cancel();

        return { kind: 'unauthorized' };
      }

      if (!response.ok) {
        await response.body?.cancel();

        return { kind: 'unavailable', detail: `HTTP ${response.status}` };
      }

      return { kind: 'ok', body: await response.json() };
    } catch (error) {
      return { kind: 'unavailable', detail: describeError(error) };
    }
  }

  return {
    async getUser(token) {
      const outcome = await get('/auth/v1/user', token);

      if (outcome.kind !== 'ok') return outcome;

      const id = (outcome.body as { id?: unknown } | null)?.id;

      // 다음 단계에서 URL 에 넣으므로 UUID 가 아니면 쓰지 않는다
      if (typeof id !== 'string' || !isUuid(id))
        return { kind: 'unavailable', detail: 'auth 응답에 user id 가 없습니다' };

      return { kind: 'ok', userId: id.toLowerCase() };
    },

    async checkMembership(token, roomId, userId) {
      // roomId·userId 는 호출 전에 UUID 로 검증된 값이다
      const query = `select=user_id&room_id=eq.${roomId}&user_id=eq.${userId}&limit=1`;
      const outcome = await get(`/rest/v1/room_members?${query}`, token);

      if (outcome.kind !== 'ok') return outcome;
      if (!Array.isArray(outcome.body)) return { kind: 'unavailable', detail: 'room_members 응답이 배열이 아닙니다' };

      return outcome.body.length > 0 ? { kind: 'member' } : { kind: 'not_member' };
    },
  };
}
