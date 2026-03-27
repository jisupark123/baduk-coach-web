import { useCallback, useEffect, useRef, useState } from 'react';
import { Board, CanvasBoard, classicStoneStyleConfig, woodBoardStyleConfig } from '@dodagames/go';
import { useDocument } from '@yorkie-js/react';
import { MousePointer2 } from 'lucide-react';

import type { Presence } from '@/features/review/presence.type';
import { throttle } from '@/shared/utils/throttle';

type CursorState = {
  current: { x: number; y: number };
  target: { x: number; y: number };
  velocity: { x: number; y: number };
  lastUpdate: number;
  name: string;
  color: string;
  isLocal: boolean;
};

export default function BoardArea({ board }: { board: Board }) {
  const { presences, update } = useDocument<unknown, Presence>();
  const [cursors, setCursors] = useState<Record<string, CursorState>>({}); // userId -> cursorState
  const containerRef = useRef<HTMLDivElement>(null);

  // 마우스 이동 시 좌표를 전체 영역 대비 비율(0~1)로 변환하여 Yorkie 서버에 업데이트합니다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const handlePointerMove = useCallback(
    throttle((e: React.PointerEvent<HTMLDivElement>) => {
      if (!containerRef.current) return;

      // 컨테이너의 화면상 위치와 크기를 가져옵니다.
      const rect = containerRef.current.getBoundingClientRect();

      // 전체 마우스 위치에서 컨테이너의 시작 위치를 빼고, 다시 컨테이너 크기로 나누어
      // 상대적인 X, Y 비율 (percentage / 100) 값으로 만듭니다.
      // 이렇게 하면 기기마다 해상도나 컴포넌트 크기가 달라도 동일한 위치로 커서가 동기화됩니다.
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;

      update((_, presence) => {
        presence.set({ cursor: { x, y, t: performance.now() } });
      });
    }, 33),
    [update],
  );

  // 마우스가 바둑판 컴포넌트를 벗어나면 커서 위치 초기화 (화면에서 보이지 않게 처리)
  const handlePointerLeave = useCallback(() => {
    handlePointerMove.cancel();
    update((_, presence) => {
      presence.set({ cursor: null });
    });
  }, [update, handlePointerMove]);

  function calcNextCursorState(
    prev: CursorState | undefined,
    x: number,
    y: number,
    t: number,
    meta: { name: string; color: string; isLocal: boolean },
  ): CursorState {
    if (!prev) {
      return {
        current: { x, y },
        target: { x, y },
        velocity: { x: 0, y: 0 },
        lastUpdate: t,
        ...meta,
      };
    }

    const dt = (t - prev.lastUpdate) / 1000;

    const velocity =
      dt > 0
        ? {
            x: (x - prev.target.x) / dt,
            y: (y - prev.target.y) / dt,
          }
        : prev.velocity;

    return {
      ...prev,
      target: { x, y },
      velocity,
      lastUpdate: t,
      ...meta,
    };
  }

  useEffect(() => {
    setCursors((prev) => {
      const next: Record<string, CursorState> = {};

      presences.forEach(({ clientID, presence }, idx) => {
        const { cursor } = presence;

        // 커서 객체가 없으면 새로운 상태에 추가하지 않음 (자연스럽게 제거됨)
        if (!cursor) {
          return;
        }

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

  return (
    <div
      ref={containerRef}
      className='relative aspect-square w-full max-w-[700px]'
      onPointerLeave={handlePointerLeave}
      onPointerMove={handlePointerMove}
    >
      {/* <CustomCursor /> */}
      <CanvasBoard
        board={board}
        boardStyleConfig={woodBoardStyleConfig}
        handleLeftClick={() => {}}
        stoneStyleConfig={classicStoneStyleConfig}
      />

      {/* 모든 사용자(로컬 포함)의 움직이는 마우스 커서 렌더링 */}
      {Object.entries(cursors)
        .filter(([_, state]) => !state.isLocal)
        .map(([userId, state]) => (
          <div
            key={userId}
            className='pointer-events-none absolute z-50'
            style={{
              // 보간된 current 값으로 위치를 지정합니다.
              left: `${state.current.x * 100}%`,
              top: `${state.current.y * 100}%`,
              transform: 'translate(-20%, -24%)', // 기본 SVG 팁이 최대한 완벽하게 클릭 위치를 향하도록 정밀하게 치우침 보정
              color: state.isLocal ? '#000000' : state.color, // 로컬 마우스는 항상 검은색으로 표시
            }}
          >
            <MousePointer2 size={20} fill='currentColor' stroke='white' strokeWidth={1} />
            {!state.isLocal && (
              <span
                className='absolute top-4 left-4 flex h-5 w-5 items-center justify-center rounded-sm text-xs font-normal text-white shadow-sm'
                style={{ backgroundColor: state.color }}
              >
                {state.name[0].toUpperCase()}
              </span>
            )}
          </div>
        ))}
    </div>
  );
}
