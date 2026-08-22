'use client';

import { MousePointer2 } from 'lucide-react';

import { useRemoteCursors } from '@/features/rooms/realtime/useRoomCursors';
import type { RoomMemberWithProfile } from '@/features/rooms/types';

/**
 * 다른 참가자의 커서 레이어.
 *
 * 색은 payload 가 아니라 `room_members.color` 에서 가져온다 (단일 출처).
 * 좌표는 반상 영역 기준 정규화 실수라 판 크기가 달라져도 그대로 맞는다.
 */
export function CursorOverlay({ members }: { members: RoomMemberWithProfile[] }) {
  const cursors = useRemoteCursors();

  return (
    <>
      {cursors.map(([userId, state]) => {
        const member = members.find((row) => row.userId === userId);

        // 아직 서버 데이터에 없는 사람(승인 직후 등)은 색을 특정할 수 없으므로 그리지 않는다
        if (!member) return null;

        return (
          <div
            key={userId}
            className='pointer-events-none absolute z-50 -translate-x-0.5 -translate-y-0.5'
            style={{ left: `${state.current.x * 100}%`, top: `${state.current.y * 100}%`, color: member.color }}
          >
            <MousePointer2 className='size-5' fill='currentColor' stroke='white' strokeWidth={1} />
            <span
              className='absolute top-4 left-4 rounded px-1.5 py-0.5 text-xs whitespace-nowrap text-white shadow-sm'
              style={{ backgroundColor: member.color }}
            >
              {member.nickname}
            </span>
          </div>
        );
      })}
    </>
  );
}
