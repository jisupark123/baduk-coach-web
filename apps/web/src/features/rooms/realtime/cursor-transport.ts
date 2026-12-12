import type { RealtimeChannel } from '@supabase/supabase-js';

import { bindBroadcast } from '@/features/rooms/realtime/useRoomBroadcast';

/**
 * 커서 메시지를 실어 나르는 통로. 커서 훅은 이 모양만 보고, 실제 통로(Supabase Realtime · 자체 서버 등)는
 * 구현체가 정한다 — 통로를 바꿀 때는 구현체를 하나 더 만들고 `CursorTransportProvider` 에서 갈아 끼운다.
 * 지금은 릴레이(`cursor-relay.ts`)를 우선하고 Supabase 로 자동 전환한다(`cursor-failover.ts`, `CURSOR_TRANSPORT.md`).
 *
 * 약속은 "보내고 잊는다"뿐이다. 커서는 유실을 허용하는 레이어라 도착 · 순서 · 재전송을 보장하지 않는다.
 * 보장을 얹으면 그걸 못 지키는 통로로는 옮길 수 없게 된다.
 *
 * 커서만 다룬다. 접속자(Presence) · 수순 · 방 상태는 `RoomChannelProvider` 의 몫이다.
 */
export type CursorTransport = {
  /** 지금 보낼 수 있는 상태인가. false 면 호출하는 쪽이 메시지를 버린다 */
  isReady(): boolean;
  /** 같은 방의 다른 참가자에게 보낸다. 나에게는 되돌아오지 않는다 */
  send(event: string, payload: unknown): void;
  /** `event` 수신을 구독하고 해제 함수를 돌려준다. 페이로드 형식 검증은 핸들러가 한다 */
  subscribe(event: string, handler: (payload: unknown) => void): () => void;
};

/** Supabase 구현체에 필요한 채널의 최소 모양. 테스트에서 가짜 채널을 넣을 수 있게 좁혀 둔다 */
export type CursorChannel = Pick<RealtimeChannel, 'on' | 'send' | 'state'>;

/** 방 채널의 broadcast 로 커서를 실어 나른다. 채널의 생성 · 정리는 `RoomChannelProvider` 가 한다 */
export function createSupabaseCursorTransport(channel: CursorChannel): CursorTransport {
  return {
    // 구독 전이면 supabase-js 가 HTTP 로 대신 쏜다 — 커서 몇 점에 요청 한 건은 낭비다
    isReady: () => channel.state === 'joined',
    send: (event, payload) => {
      void channel.send({ type: 'broadcast', event, payload });
    },
    subscribe: (event, handler) => bindBroadcast<unknown>(channel, event, handler) ?? (() => undefined),
  };
}
