'use client';

import { useEffect } from 'react';

import { startRoomTouch } from '@/features/rooms/activity';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 방 활동 신호. UI 는 없다.
 *
 * 방 화면을 연 멤버는 역할 · 게스트 여부와 관계없이 `ROOM_TOUCH_MS` 마다 `touch_room` 을 보낸다.
 * 모든 멤버의 신호가 서버의 유휴 판정 시간(10분) 동안 끊기면 pg_cron 이 방을 지운다 — 이미 지워진 방은
 * RoomStateProvider 가 다음 동기화에서 not-found 로 보낸다.
 *
 * 재동기화 신호(구독 성립 · 탭 복귀 · 네트워크 복구)에도 즉시 한 번 더 보낸다 — 모바일 백그라운드에서
 * 타이머가 멈춰 있다 돌아온 경우를 위해서다. Realtime 연결과 무관한 REST 호출이라 연결 상태로 막지 않는다.
 */
export function RoomActivity() {
  const { resyncToken } = useRoomChannel();
  const { roomId } = useRoomState();

  useEffect(
    () =>
      startRoomTouch({
        // rpc 빌더는 then 이 불려야 실행된다 — startRoomTouch 가 then 을 불러 실행한다
        touch: () => getSupabase().rpc('touch_room', { p_room_id: roomId }),
      }),
    [roomId, resyncToken],
  );

  return null;
}
