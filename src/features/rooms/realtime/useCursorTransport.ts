'use client';

import { useEffect, useMemo, useRef } from 'react';

import { createSupabaseCursorTransport, type CursorTransport } from '@/features/rooms/realtime/cursor-transport';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';

/**
 * 지금 쓰는 커서 통로. 아직 연결되지 않았으면 null.
 *
 * 통로 구현체를 고르는 곳은 **여기 한 곳**이다. 다른 통로로 옮길 때는 이 훅이 돌려주는 구현체만 바꾼다.
 */
export function useCursorTransport(): CursorTransport | null {
  const { channel } = useRoomChannel();

  return useMemo(() => (channel ? createSupabaseCursorTransport(channel) : null), [channel]);
}

/**
 * 통로의 `event` 를 구독한다. 통로가 아직 없으면 아무것도 하지 않는다.
 *
 * 구독은 통로가 바뀔 때만 새로 건다. 핸들러는 렌더마다 새로 만들어도 된다 — 이벤트가 오면 마지막으로
 * 커밋된 핸들러가 불린다 (`useChannelBroadcast` 와 같은 이유로 ref 는 커밋 뒤 effect 에서 갱신한다).
 */
export function useCursorEvent(transport: CursorTransport | null, event: string, handler: (payload: unknown) => void) {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => transport?.subscribe(event, (payload) => handlerRef.current(payload)), [transport, event]);
}
