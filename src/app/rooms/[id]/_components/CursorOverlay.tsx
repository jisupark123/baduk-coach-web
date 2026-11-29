'use client';

import { MousePointer2 } from 'lucide-react';

import { useRemoteCursors } from '@/features/rooms/realtime/useRoomCursors';
import type { RoomMemberWithProfile } from '@/features/rooms/types';

/**
 * 다른 참가자의 커서 레이어.
 *
 * 색은 payload 가 아니라 `room_members.color` 에서 가져온다 (단일 출처).
 * 좌표는 반상 영역 기준 정규화 실수라 판 크기가 달라져도 그대로 맞는다.
 *
 * 커서 위치는 React state 가 아니라 rAF 루프가 DOM 에 직접 쓴다(`useRemoteCursors` 참고).
 * 이 컴포넌트는 "몇 명이 보이는가"만 리렌더 대상으로 삼고, 각 커서 엘리먼트를 `register` 로 넘긴다.
 */
export function CursorOverlay({ members }: { members: RoomMemberWithProfile[] }) {
  const { userIds, register, containerRef } = useRemoteCursors();

  return (
    <div ref={containerRef} className='pointer-events-none absolute inset-0'>
      {userIds.map((userId) => {
        const member = members.find((row) => row.userId === userId);

        // 아직 서버 데이터에 없는 사람(승인 직후 등)은 색을 특정할 수 없으므로 그리지 않는다
        if (!member) return null;

        return (
          // 위치는 rAF 루프가 이 엘리먼트의 style.transform(translate3d) 을 직접 쓴다.
          // 커서 끝점을 좌표에 맞추는 오프셋은 transform 을 덮어쓰지 않도록 안쪽 엘리먼트에 둔다
          <div
            key={userId}
            ref={(el) => register(userId, el)}
            className='absolute top-0 left-0 z-50 will-change-transform'
          >
            <div className='-translate-x-0.5 -translate-y-0.5' style={{ color: member.color }}>
              <MousePointer2 className='size-5' fill='currentColor' stroke='white' strokeWidth={1} />
              <span
                className='absolute top-4 left-4 rounded px-1.5 py-0.5 text-xs whitespace-nowrap text-white shadow-sm'
                style={{ backgroundColor: member.color }}
              >
                {member.nickname}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
