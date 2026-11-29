'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  applyCursorMove,
  cursorPosition,
  pruneStaleCursors,
  CURSOR_EVENT,
  CURSOR_LEAVE_EVENT,
  CURSOR_THROTTLE_MS,
  type CursorLeavePayload,
  type CursorPayload,
  type CursorState,
} from '@/features/rooms/realtime/cursor';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { throttle } from '@/shared/utils/throttle';

/** stale 정리를 매 프레임이 아니라 이 간격(ms)으로만 검사한다 — 매 프레임 돌려도 되지만 그럴 필요가 없다 */
const PRUNE_INTERVAL_MS = 1000;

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
      // 커서는 데스크톱 전용이다. 터치는 손가락 위치를 커서로 보낼 이유가 없다
      if (event.pointerType === 'touch') return;

      const stage = stageRef.current;

      if (!stage) return;

      const rect = stage.getBoundingClientRect();

      send({
        u: meId,
        x: (event.clientX - rect.left) / rect.width,
        y: (event.clientY - rect.top) / rect.height,
        t: performance.now(),
      });
    },
    [meId, send, stageRef],
  );

  const handlePointerLeave = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType === 'touch') return;

      // 예약된 마지막 좌표가 leave 뒤에 도착하면 커서가 되살아난다
      send.cancel();

      if (channel?.state !== 'joined') return;

      const payload: CursorLeavePayload = { u: meId };

      void channel.send({ type: 'broadcast', event: CURSOR_LEAVE_EVENT, payload });
    },
    [channel, meId, send],
  );

  return { handlePointerMove, handlePointerLeave };
}

/**
 * 남의 커서 수신 + 렌더.
 *
 * 좌표는 React state 가 아니라 ref(Map) 에 두고, rAF 루프에서 DOM 엘리먼트의
 * `transform` 을 직접 갱신한다 — 매 프레임 `setState` → 리렌더를 거치면 프레임 드랍이
 * 겹칠 때 더 거칠어진다. React state 는 "지금 화면에 몇 명의 커서가 있는가"
 * (join/leave/stale/offline) 만 들고 있는다.
 *
 * 좌표계는 `containerRef` 가 매달린 컨테이너 크기 기준이다. 커서를 실제로 그리는
 * 컴포넌트에서 `containerRef` 를 오버레이 컨테이너에, `register` 를 각 커서 엘리먼트의
 * ref 콜백으로 연결한다.
 */
export function useRemoteCursors() {
  const { channel, onlineIds } = useRoomChannel();

  const cursorsRef = useRef<Map<string, CursorState>>(new Map());
  const elementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ width: 0, height: 0 });

  const [userIds, setUserIds] = useState<string[]>([]);

  const paint = useCallback((userId: string) => {
    const state = cursorsRef.current.get(userId);
    const el = elementsRef.current.get(userId);

    if (!state || !el) return;

    // ResizeObserver 콜백은 커밋 이후 비동기로 돈다. register 가 커밋 중(첫 커서 등록 시점) 바로
    // paint 를 부르면 아직 sizeRef 가 채워지기 전이라 (0,0)px 에 그려질 수 있다 — 그때만 한 번
    // getBoundingClientRect 로 직접 재서 채운다(매 프레임 측정하지 않는다)
    if (sizeRef.current.width === 0 || sizeRef.current.height === 0) {
      const rect = containerRef.current?.getBoundingClientRect();

      if (!rect) return;

      sizeRef.current = { width: rect.width, height: rect.height };
    }

    const { width, height } = sizeRef.current;
    const pos = cursorPosition(state, performance.now());

    el.style.transform = `translate3d(${pos.x * width}px, ${pos.y * height}px, 0)`;
  }, []);

  // 커서 엘리먼트 등록. 등록 시점에 바로 한 번 그려 (0, 0) 에서 한 프레임 깜빡이는 것을 막는다
  const register = useCallback(
    (userId: string, el: HTMLElement | null) => {
      if (el) {
        elementsRef.current.set(userId, el);
        paint(userId);
      } else {
        elementsRef.current.delete(userId);
      }
    },
    [paint],
  );

  // 오버레이 컨테이너 크기. state 로 두면 리사이즈마다 리렌더가 생기므로 ref 에만 보관한다
  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;

      sizeRef.current = { width: entry.contentRect.width, height: entry.contentRect.height };
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!channel) return;

    // supabase-js 에는 개별 바인딩 해제 API 가 없다. 언마운트 후에는 핸들러를 무력화한다
    let active = true;

    channel
      .on('broadcast', { event: CURSOR_EVENT }, ({ payload }: { payload: CursorPayload }) => {
        if (!active) return;

        const now = performance.now();
        const prev = cursorsRef.current.get(payload.u);

        cursorsRef.current.set(payload.u, applyCursorMove(prev, { x: payload.x, y: payload.y }, payload.t, now));

        if (!prev) setUserIds((ids) => (ids.includes(payload.u) ? ids : [...ids, payload.u]));
      })
      .on('broadcast', { event: CURSOR_LEAVE_EVENT }, ({ payload }: { payload: CursorLeavePayload }) => {
        if (!active) return;

        cursorsRef.current.delete(payload.u);
        elementsRef.current.delete(payload.u);
        setUserIds((ids) => (ids.includes(payload.u) ? ids.filter((id) => id !== payload.u) : ids));
      });

    return () => {
      active = false;
    };
  }, [channel]);

  // 커서가 하나도 없으면 루프 자체를 돌리지 않는다.
  // 모든 커서가 도착 세그먼트를 다 재생했는지까지 추적해 멈추는 편이 더 절약되지만,
  // 사람이 계속 마우스를 움직이는 한 어차피 계속 돌아야 하는 루프라 이득 대비 복잡도가 크지 않다.
  useEffect(() => {
    if (userIds.length === 0) return;

    let frame: number;
    let lastPrune = performance.now();

    const loop = () => {
      const now = performance.now();

      userIds.forEach((userId) => paint(userId));

      if (now - lastPrune >= PRUNE_INTERVAL_MS) {
        lastPrune = now;

        const record: Record<string, CursorState> = {};

        cursorsRef.current.forEach((state, userId) => {
          record[userId] = state;
        });

        const pruned = pruneStaleCursors(record, now);

        if (pruned !== record) {
          cursorsRef.current = new Map(Object.entries(pruned));
          elementsRef.current.forEach((_, userId) => {
            if (!pruned[userId]) elementsRef.current.delete(userId);
          });
          setUserIds((ids) => ids.filter((userId) => pruned[userId]));
        }
      }

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(frame);
  }, [userIds, paint]);

  // 접속이 끊긴 사람의 커서는 stale 타임아웃을 기다리지 않고 즉시 감춘다
  const visibleUserIds = useMemo(() => userIds.filter((userId) => onlineIds.has(userId)), [userIds, onlineIds]);

  return { userIds: visibleUserIds, register, containerRef };
}
