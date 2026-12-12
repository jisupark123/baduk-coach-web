import type { RelayCursorTransport } from '@/features/rooms/realtime/cursor-relay';
import type { CursorTransport } from '@/features/rooms/realtime/cursor-transport';

/** 메시지 하나를 실을 통로. null 이면 보낼 수 있는 통로가 없어 버린다 */
export type CursorRoute = 'relay' | 'supabase' | null;

/**
 * 메시지 하나를 어느 통로로 보낼지 고른다.
 *
 * 받는 쪽은 두 통로를 모두 듣는다. 그래서 보내는 쪽은 "지금 방에 있는 모두가 받을 수 있는 통로"를 고르면 된다.
 * 릴레이는 Presence 로 보이는 다른 접속자 **전원**이 릴레이에 붙어 있을 때만 쓴다 — 서버가 통째로 죽었을 때뿐 아니라
 * 상대 한 명만 릴레이에 못 붙었을 때도 그 사람에게 내 커서가 보여야 한다. 그 밖에는 Supabase 로 보낸다.
 *
 * 다른 접속자가 없으면 릴레이 조건은 그대로 성립한다(받을 사람이 없으니 어느 쪽이든 같다).
 * 실제로는 그 전에 `hasCursorAudience` 가 송신을 막는다.
 *
 * @param others Presence 로 확인된 접속자 중 나를 뺀 user id
 * @param peers 릴레이가 알려 준 같은 방의 다른 사용자 id
 */
export function chooseCursorRoute({
  relayReady,
  supabaseReady,
  others,
  peers,
}: {
  relayReady: boolean;
  supabaseReady: boolean;
  others: Iterable<string>;
  peers: ReadonlySet<string>;
}): CursorRoute {
  if (relayReady && Array.from(others).every((userId) => peers.has(userId))) return 'relay';

  return supabaseReady ? 'supabase' : null;
}

/** Presence 접속자 집합에서 나를 뺀다 */
export function otherOnlineIds(onlineIds: ReadonlySet<string>, meId: string): string[] {
  return Array.from(onlineIds).filter((userId) => userId !== meId);
}

/** 자동 전환 통로. 지금 다른 접속자를 알려 주는 입구가 더 있다 */
export type FailoverCursorTransport = CursorTransport & {
  /** Presence 로 확인된 다른 접속자(나 제외). Presence 가 바뀔 때마다 넣는다 */
  setOthers(others: Iterable<string>): void;
};

/**
 * 릴레이와 Supabase 를 묶어 하나의 커서 통로로 쓴다.
 *
 * - 수신: 두 통로를 모두 구독한다. 상대가 어느 통로로 보내든 받는다.
 * - 송신: 메시지마다 `chooseCursorRoute` 로 한 통로만 고른다. 양쪽에 겹쳐 보내지 않는다.
 * - 준비: 둘 중 하나라도 보낼 수 있으면 준비된 상태다.
 *
 * 다른 접속자는 `setOthers` 로 받아 들고 있는다. Presence 가 바뀔 때마다 통로 객체를 새로 만들면 커서 훅의
 * 구독 · 예약 전송이 매번 다시 걸린다.
 */
export function createFailoverCursorTransport({
  relay,
  supabase,
}: {
  relay: Pick<RelayCursorTransport, 'isReady' | 'send' | 'subscribe' | 'peers'>;
  supabase: CursorTransport | null;
}): FailoverCursorTransport {
  let others: string[] = [];

  return {
    isReady: () => relay.isReady() || (supabase?.isReady() ?? false),
    send: (event, payload) => {
      const route = chooseCursorRoute({
        relayReady: relay.isReady(),
        supabaseReady: supabase?.isReady() ?? false,
        others,
        peers: relay.peers(),
      });

      if (route === 'relay') relay.send(event, payload);
      else if (route === 'supabase') supabase?.send(event, payload);
    },
    subscribe: (event, handler) => {
      const offRelay = relay.subscribe(event, handler);
      const offSupabase = supabase?.subscribe(event, handler);

      return () => {
        offRelay();
        offSupabase?.();
      };
    },
    setOthers: (next) => {
      others = Array.from(next);
    },
  };
}
