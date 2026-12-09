'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  appendSample,
  applyCursorSamples,
  cursorPosition,
  encodeSamples,
  findStaleCursors,
  isCursorSettled,
  parseCursorPayload,
  roundCoord,
  CURSOR_EVENT,
  CURSOR_LEAVE_EVENT,
  CURSOR_THROTTLE_MS,
  type CursorLeavePayload,
  type CursorPayload,
  type CursorSample,
  type CursorState,
} from '@/features/rooms/realtime/cursor';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';

/** stale 정리 주기(ms). rAF 루프는 커서가 멈추면 쉬므로 정리는 별도 타이머로 돈다 */
const PRUNE_INTERVAL_MS = 1000;

/**
 * 내 커서 송신. 좌표는 `stageRef` 영역 기준 정규화 실수(0~1)로 보낸다.
 *
 * 포인터 이벤트마다 샘플을 버퍼에 쌓고, `CURSOR_THROTTLE_MS` 마다 버퍼를 통째로 보낸다.
 * 쉬고 있다가 움직이기 시작한 첫 좌표는 기다리지 않고 바로 보낸다(leading edge).
 * 예약 전송은 예약 시점이 아니라 **전송 시점의 버퍼**를 보내므로 마지막 좌표가 항상 최신이다.
 *
 * 상태를 두지 않으므로 마우스를 움직여도 리렌더가 일어나지 않는다.
 */
export function useCursorBroadcast(stageRef: React.RefObject<HTMLElement | null>) {
  const { channel, meId } = useRoomChannel();

  const bufferRef = useRef<CursorSample[]>([]);
  const timerRef = useRef<number | null>(null);
  const lastFlushRef = useRef(0);
  // 반상 위치·크기 캐시. pointermove 마다 getBoundingClientRect 로 강제 레이아웃을 일으키지 않는다
  const rectRef = useRef<DOMRect | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const flush = useCallback(() => {
    timerRef.current = null;

    const samples = bufferRef.current;

    bufferRef.current = [];

    if (samples.length === 0) return;

    lastFlushRef.current = performance.now();

    // 구독 전이면 supabase-js 가 HTTP 로 대신 쏜다 — 커서 몇 점에 요청 한 건은 낭비다
    if (channel?.state !== 'joined') return;

    const payload: CursorPayload = { u: meId, s: encodeSamples(samples) };

    void channel.send({ type: 'broadcast', event: CURSOR_EVENT, payload });
  }, [channel, meId]);

  // 채널이 바뀌거나 언마운트되면 예약 전송을 버린다
  useEffect(
    () => () => {
      clearTimer();
      bufferRef.current = [];
    },
    [clearTimer, flush],
  );

  // 판 크기가 바뀌거나 스크롤·리사이즈로 위치가 바뀌면 캐시를 버린다
  useEffect(() => {
    const stage = stageRef.current;

    if (!stage) return;

    const invalidate = () => {
      rectRef.current = null;
    };

    const observer = new ResizeObserver(invalidate);

    observer.observe(stage);
    window.addEventListener('scroll', invalidate, { capture: true, passive: true });
    window.addEventListener('resize', invalidate, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', invalidate, { capture: true });
      window.removeEventListener('resize', invalidate);
    };
  }, [stageRef]);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      // 커서는 데스크톱 전용이다. 터치는 손가락 위치를 커서로 보낼 이유가 없다
      if (event.pointerType === 'touch') return;

      const stage = stageRef.current;

      if (!stage) return;

      rectRef.current ??= stage.getBoundingClientRect();

      const rect = rectRef.current;

      if (rect.width === 0 || rect.height === 0) return;

      const now = performance.now();

      bufferRef.current = appendSample(bufferRef.current, {
        x: roundCoord((event.clientX - rect.left) / rect.width),
        y: roundCoord((event.clientY - rect.top) / rect.height),
        t: now,
      });

      if (timerRef.current !== null) return;

      const remaining = CURSOR_THROTTLE_MS - (now - lastFlushRef.current);

      if (remaining <= 0) flush();
      else timerRef.current = window.setTimeout(flush, remaining);
    },
    [flush, stageRef],
  );

  const handlePointerLeave = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType === 'touch') return;

      // 예약된 마지막 좌표가 leave 뒤에 도착하면 커서가 되살아난다
      clearTimer();
      bufferRef.current = [];
      // 다시 들어올 때는 레이아웃이 바뀌었을 수 있다 (사이드바 토글 등 크기 변화 없는 이동)
      rectRef.current = null;

      if (channel?.state !== 'joined') return;

      const payload: CursorLeavePayload = { u: meId };

      void channel.send({ type: 'broadcast', event: CURSOR_LEAVE_EVENT, payload });
    },
    [channel, clearTimer, meId],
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
 * rAF 루프는 패킷이 오면 깨어나고, 모든 커서가 버퍼를 다 재생하면 멈춘다.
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
  const frameRef = useRef<number | null>(null);

  const [userIds, setUserIds] = useState<string[]>([]);

  const paint = useCallback((userId: string, now: number) => {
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
    const pos = cursorPosition(state, now);

    el.style.transform = `translate3d(${pos.x * width}px, ${pos.y * height}px, 0)`;
  }, []);

  const paintAll = useCallback(() => {
    const now = performance.now();

    elementsRef.current.forEach((_, userId) => paint(userId, now));
  }, [paint]);

  // 루프가 쉬고 있으면 깨운다. 엘리먼트가 아직 없는 커서(첫 등록 전)도 재생 중이면 루프를 유지해야
  // 등록 직후부터 이어서 움직인다 — 그래서 정지 판단은 엘리먼트가 아니라 커서 상태로 한다
  const wake = useCallback(() => {
    if (frameRef.current !== null) return;

    const loop = () => {
      const now = performance.now();
      let moving = false;

      cursorsRef.current.forEach((state, userId) => {
        paint(userId, now);

        if (!isCursorSettled(state, now)) moving = true;
      });

      frameRef.current = moving ? requestAnimationFrame(loop) : null;
    };

    frameRef.current = requestAnimationFrame(loop);
  }, [paint]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);

      frameRef.current = null;
    },
    [],
  );

  // 커서 엘리먼트 등록. 등록 시점에 바로 한 번 그려 (0, 0) 에서 한 프레임 깜빡이는 것을 막는다
  const register = useCallback(
    (userId: string, el: HTMLElement | null) => {
      if (el) {
        elementsRef.current.set(userId, el);
        paint(userId, performance.now());
        wake();
      } else {
        elementsRef.current.delete(userId);
      }
    },
    [paint, wake],
  );

  // 오버레이 컨테이너 크기. state 로 두면 리사이즈마다 리렌더가 생기므로 ref 에만 보관한다.
  // 루프가 쉬고 있을 수 있으므로 크기가 바뀌면 직접 다시 그린다
  useEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;

      sizeRef.current = { width: entry.contentRect.width, height: entry.contentRect.height };
      paintAll();
    });

    observer.observe(container);

    return () => observer.disconnect();
  }, [paintAll]);

  useEffect(() => {
    if (!channel) return;

    // supabase-js 에는 개별 바인딩 해제 API 가 없다. 언마운트 후에는 핸들러를 무력화한다
    let active = true;

    channel
      .on('broadcast', { event: CURSOR_EVENT }, ({ payload }: { payload: unknown }) => {
        if (!active) return;

        const parsed = parseCursorPayload(payload);

        if (!parsed || parsed.samples.length === 0) return;

        const { userId, samples } = parsed;
        const prev = cursorsRef.current.get(userId);
        const next = applyCursorSamples(prev, samples, performance.now());

        if (!next) return;

        cursorsRef.current.set(userId, next);
        wake();

        if (!prev) setUserIds((ids) => (ids.includes(userId) ? ids : [...ids, userId]));
      })
      .on('broadcast', { event: CURSOR_LEAVE_EVENT }, ({ payload }: { payload: CursorLeavePayload }) => {
        if (!active || typeof payload?.u !== 'string') return;

        cursorsRef.current.delete(payload.u);
        elementsRef.current.delete(payload.u);
        setUserIds((ids) => (ids.includes(payload.u) ? ids.filter((id) => id !== payload.u) : ids));
      });

    return () => {
      active = false;
    };
  }, [channel, wake]);

  // 커서가 하나도 없으면 정리 타이머도 돌리지 않는다
  const hasCursors = userIds.length > 0;

  useEffect(() => {
    if (!hasCursors) return;

    const timer = window.setInterval(() => {
      const stale = findStaleCursors(cursorsRef.current, performance.now());

      if (stale.length === 0) return;

      const cursors = cursorsRef.current;

      stale.forEach((userId) => cursors.delete(userId));
      elementsRef.current.forEach((_, userId) => {
        if (!cursors.has(userId)) elementsRef.current.delete(userId);
      });
      setUserIds((ids) => ids.filter((userId) => !stale.includes(userId)));
    }, PRUNE_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [hasCursors]);

  // 접속이 끊긴 사람의 커서는 stale 타임아웃을 기다리지 않고 즉시 감춘다
  const visibleUserIds = useMemo(() => userIds.filter((userId) => onlineIds.has(userId)), [userIds, onlineIds]);

  return { userIds: visibleUserIds, register, containerRef };
}
