import { useCallback, useRef } from 'react';
import { Board, CanvasBoard, classicStoneStyleConfig, woodBoardStyleConfig } from '@dodagames/go';
import { useDocument } from '@yorkie-js/react';
import { MousePointer2 } from 'lucide-react';

import type { Presence } from '@/features/presence/presence.type';

export default function BoardArea({ board }: { board: Board }) {
  const { presences, update } = useDocument<unknown, Presence>();
  const containerRef = useRef<HTMLDivElement>(null);

  // 마우스 이동 시 좌표를 전체 영역 대비 비율(0~1)로 변환하여 Yorkie 서버에 업데이트합니다.
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!containerRef.current) return;

      // 컨테이너의 화면상 위치와 크기를 가져옵니다.
      const rect = containerRef.current.getBoundingClientRect();

      // 전체 마우스 위치에서 컨테이너의 시작 위치를 빼고, 다시 컨테이너 크기로 나누어
      // 상대적인 X, Y 비율 (percentage / 100) 값으로 만듭니다.
      // 이렇게 하면 기기마다 해상도나 컴포넌트 크기가 달라도 동일한 위치로 커서가 동기화됩니다.
      const x = (e.clientX - rect.left) / rect.width;
      const y = (e.clientY - rect.top) / rect.height;

      update((_, presence) => {
        presence.set({ cursor: { x, y } });
      });
    },
    [update],
  );

  // 마우스가 바둑판 컴포넌트를 벗어나면 커서 위치 초기화 (화면에서 보이지 않게 처리)
  const handlePointerLeave = useCallback(() => {
    update((_, presence) => {
      presence.set({ cursor: null });
    });
  }, [update]);

  return (
    <div
      ref={containerRef}
      className='relative aspect-square w-full max-w-[700px] cursor-none'
      onPointerLeave={handlePointerLeave}
      onPointerMove={handlePointerMove}
    >
      <CanvasBoard
        board={board}
        boardStyleConfig={woodBoardStyleConfig}
        handleLeftClick={() => {}}
        stoneStyleConfig={classicStoneStyleConfig}
      />

      {/* 모든 사용자(로컬 포함)의 움직이는 마우스 커서 렌더링 */}
      {presences.map((peer, idx) => {
        const { cursor, color } = peer.presence;
        const isLocal = idx === 0; // 첫 번째 인덱스는 로컬 사용자

        // 커서 위치 값이 존재하지 않는 경우 (화면 로딩 중, 또는 컨테이너 바깥에 있을 때)
        if (!cursor) return null;

        return (
          <div
            key={peer.clientID}
            className='pointer-events-none absolute z-50 transition-all duration-75 ease-out'
            style={{
              // 계산된 비율값(0~1)에 100을 곱하여 %로 위치 지정을 합니다.
              left: `${cursor.x * 100}%`,
              top: `${cursor.y * 100}%`,
              transform: 'translate(-20%, -24%)', // 기본 SVG 팁이 최대한 완벽하게 클릭 위치를 향하도록 정밀하게 치우침 보정
              color: isLocal ? '#000000' : color, // 로컬 마우스는 항상 검은색으로 표시
            }}
          >
            <MousePointer2 size={20} fill='currentColor' stroke='white' strokeWidth={1} />
            {!isLocal && (
              <span
                className='absolute top-4 left-4 flex h-5 w-5 items-center justify-center rounded-sm text-xs font-normal text-white shadow-sm'
                style={{ backgroundColor: color }}
              >
                {peer.presence.name[0].toUpperCase()}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
