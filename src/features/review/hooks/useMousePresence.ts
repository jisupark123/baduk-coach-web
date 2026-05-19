import { useCallback, useEffect, useRef, useState } from 'react';
import { useDocument } from '@yorkie-js/react';

import type { Presence } from '@/features/review/presence.type';
import { throttle } from '@/shared/utils/throttle';

export type CursorState = {
  current: { x: number; y: number };
  target: { x: number; y: number };
  velocity: { x: number; y: number };
  lastUpdate: number;
  name: string;
  color: string;
  isLocal: boolean;
};

function calcNextCursorState(
  prev: CursorState | undefined,
  x: number,
  y: number,
  t: number,
  meta: { name: string; color: string; isLocal: boolean },
): CursorState {
  if (!prev) {
    return { current: { x, y }, target: { x, y }, velocity: { x: 0, y: 0 }, lastUpdate: t, ...meta };
  }

  const dt = (t - prev.lastUpdate) / 1000;
  const velocity = dt > 0 ? { x: (x - prev.target.x) / dt, y: (y - prev.target.y) / dt } : prev.velocity;

  return { ...prev, target: { x, y }, velocity, lastUpdate: t, ...meta };
}

export function useMousePresence(throttleMs = 33) {
  const { presences, update } = useDocument<unknown, Presence>();
  const [cursors, setCursors] = useState<Record<string, CursorState>>({});
  const containerRef = useRef<HTMLDivElement>(null);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const handlePointerMove = useCallback(
    throttle((e: React.PointerEvent<HTMLDivElement>) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;

      update((_, presence) => {
        presence.set({ cursor: { x, y, t: performance.now() } });
      });
    }, throttleMs),
    [update, throttleMs],
  );

  const handlePointerLeave = useCallback(() => {
    handlePointerMove.cancel();
    update((_, presence) => {
      presence.set({ cursor: null });
    });
  }, [update, handlePointerMove]);

  useEffect(() => {
    setCursors((prev) => {
      const next: Record<string, CursorState> = {};

      presences.forEach(({ clientID, presence }, idx) => {
        const { cursor } = presence;

        if (!cursor) return;
        const meta = { name: presence.name, color: presence.color, isLocal: idx === 0 };

        next[clientID] = calcNextCursorState(prev[clientID], cursor.x, cursor.y, cursor.t, meta);
      });

      return next;
    });
  }, [presences]);

  useEffect(() => {
    let frame: number;

    function loop() {
      setCursors((prev) => {
        const next = { ...prev };

        Object.keys(next).forEach((userId) => {
          const state = next[userId];
          const predicted = {
            x: state.target.x + state.velocity.x * 0.05,
            y: state.target.y + state.velocity.y * 0.05,
          };

          next[userId] = {
            ...state,
            current: {
              x: state.current.x + (predicted.x - state.current.x) * 0.18,
              y: state.current.y + (predicted.y - state.current.y) * 0.18,
            },
          };
        });

        return next;
      });
      frame = requestAnimationFrame(loop);
    }

    frame = requestAnimationFrame(loop);

    return () => cancelAnimationFrame(frame);
  }, []);

  return { containerRef, cursors, handlePointerMove, handlePointerLeave };
}
