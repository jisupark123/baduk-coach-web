'use client';

import { useEffect, useRef } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';

/** broadcast 바인딩에 필요한 채널의 최소 모양. 테스트에서 가짜 채널을 넣을 수 있게 좁혀 둔다 */
export type BroadcastChannel = Pick<RealtimeChannel, 'on'>;

/**
 * 채널에 broadcast 핸들러 하나를 걸고, 무력화 함수를 돌려준다. 채널이 없으면 아무것도 걸지 않는다.
 *
 * supabase-js 에는 개별 바인딩 해제 API 가 없다. 건 핸들러는 채널이 사라질 때까지 남으므로 해제 대신 무력화한다.
 */
export function bindBroadcast<P>(
  channel: BroadcastChannel | null,
  event: string,
  handle: (payload: P) => void,
): (() => void) | undefined {
  if (!channel) return undefined;

  let active = true;

  // 페이로드 형태는 보낸 쪽(SQL 트리거 · 다른 참가자)과의 약속이다. 형식 검증은 각 핸들러가 한다
  channel.on('broadcast', { event }, ({ payload }: { payload: unknown }) => {
    if (active) handle(payload as P);
  });

  return () => {
    active = false;
  };
}

/**
 * `channel` 의 broadcast `event` 를 구독한다. `useRoomBroadcast` 의 본체 — 채널을 직접 받아 테스트할 수 있게 갈라 둔다.
 *
 * 바인딩은 **채널 객체당 한 번**만 건다. 핸들러가 바뀔 때마다 다시 걸면 해제할 방법이 없어 죽은 핸들러가
 * 같은 채널에 계속 쌓인다. 그래서 핸들러는 ref 로 최신 것을 읽는다.
 * ref 는 렌더 중이 아니라 커밋 뒤 effect 에서 갱신한다 — 핸들러가 읽는 state 는 커밋된 값이어야 한다.
 * 언마운트 · 채널 교체 뒤에는 이전 채널에 건 핸들러를 무력화한다.
 */
export function useChannelBroadcast<P>(channel: BroadcastChannel | null, event: string, handler: (payload: P) => void) {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => bindBroadcast<P>(channel, event, (payload) => handlerRef.current(payload)), [channel, event]);
}

/**
 * 방 채널의 broadcast 이벤트 하나를 구독한다. 채널이 아직 없으면(구독 성립 전) 아무것도 하지 않는다.
 *
 * 핸들러는 렌더마다 새로 만들어도 된다 — 바인딩은 채널이 바뀔 때만 새로 걸리고, 이벤트가 오면 마지막으로
 * 커밋된 핸들러가 불린다. 핸들러 안에서 최신 state 를 그대로 읽으면 된다.
 */
export function useRoomBroadcast<P>(event: string, handler: (payload: P) => void) {
  const { channel } = useRoomChannel();

  useChannelBroadcast(channel, event, handler);
}
