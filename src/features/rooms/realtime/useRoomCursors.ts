'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  applyCursorMove,
  stepCursors,
  CURSOR_EVENT,
  CURSOR_LEAVE_EVENT,
  CURSOR_THROTTLE_MS,
  type CursorLeavePayload,
  type CursorPayload,
  type CursorState,
} from '@/features/rooms/realtime/cursor';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { throttle } from '@/shared/utils/throttle';

/**
 * 내 커서 송신. 좌표는 `stageRef` 영역 기준 정규화 실수(0~1)로 보낸다.
 *
 * 상태를 두지 않으므로 마우스를 움직여도 리렌더가 일어나지 않는다.
 */
export function useCursorBroadcast(stageRef: React.RefObject<HTMLElement | null>) {
  const { channel, meId } = useRoomChannel();

  const send = useMemo(
    () =>
      throttle((payload: CursorPayload) => {
        // 구독 전이면 supabase-js 가 HTTP 로 대신 쏜다 — 커서 한 점에 요청 한 건은 낭비다
        if (channel?.state !== 'joined') return;

        void channel.send({ type: 'broadcast', event: CURSOR_EVENT, payload });
      }, CURSOR_THROTTLE_MS),
    [channel],
  );

  useEffect(() => () => send.cancel(), [send]);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      const stage = stageRef.current;

      if (!stage) return;

      const rect = stage.getBoundingClientRect();

      send({ u: meId, x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height });
    },
    [meId, send, stageRef],
  );

  const handlePointerLeave = useCallback(() => {
    // 예약된 마지막 좌표가 leave 뒤에 도착하면 커서가 되살아난다
    send.cancel();

    if (channel?.state !== 'joined') return;

    const payload: CursorLeavePayload = { u: meId };

    void channel.send({ type: 'broadcast', event: CURSOR_LEAVE_EVENT, payload });
  }, [channel, meId, send]);

  return { handlePointerMove, handlePointerLeave };
}

/**
 * 남의 커서 수신 + 렌더 보간. `[userId, CursorState][]` 를 돌려준다.
 *
 * 40ms 간격으로 띄엄띄엄 도착하는 좌표를 그대로 그리면 커서가 툭툭 끊긴다.
 * 매 프레임 목표점으로 다가가며(속도 기반 예측 포함) 부드럽게 잇는다.
 *
 * 프레임마다 상태가 바뀌므로 **커서를 실제로 그리는 컴포넌트에서만** 호출한다.
 */
export function useRemoteCursors() {
  const { channel, onlineIds } = useRoomChannel();
  const [cursors, setCursors] = useState<Record<string, CursorState>>({});

  useEffect(() => {
    if (!channel) return;

    // supabase-js 에는 개별 바인딩 해제 API 가 없다. 언마운트 후에는 핸들러를 무력화한다
    let active = true;

    channel
      .on('broadcast', { event: CURSOR_EVENT }, ({ payload }: { payload: CursorPayload }) => {
        if (!active) return;

        setCursors((prev) => ({
          ...prev,
          [payload.u]: applyCursorMove(prev[payload.u], { x: payload.x, y: payload.y }, performance.now()),
        }));
      })
      .on('broadcast', { event: CURSOR_LEAVE_EVENT }, ({ payload }: { payload: CursorLeavePayload }) => {
        if (!active) return;

        setCursors((prev) => {
          if (!prev[payload.u]) return prev;

          const next = { ...prev };

          delete next[payload.u];

          return next;
        });
      });

    return () => {
      active = false;
    };
  }, [channel]);

  const hasCursors = Object.keys(cursors).length > 0;

  // 커서가 하나도 없으면 루프 자체를 돌리지 않는다
  useEffect(() => {
    if (!hasCursors) return;

    let frame = requestAnimationFrame(function loop() {
      setCursors((prev) => stepCursors(prev, performance.now()));
      frame = requestAnimationFrame(loop);
    });

    return () => cancelAnimationFrame(frame);
  }, [hasCursors]);

  // 접속이 끊긴 사람의 커서는 stale 타임아웃을 기다리지 않고 즉시 감춘다
  return useMemo(() => Object.entries(cursors).filter(([userId]) => onlineIds.has(userId)), [cursors, onlineIds]);
}
