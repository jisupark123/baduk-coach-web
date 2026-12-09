'use client';

import { BoardModeTools } from '@/app/rooms/[id]/_components/BoardModeTools';
import { JoinRequests } from '@/app/rooms/[id]/_components/JoinRequests';
import { MemberStack } from '@/app/rooms/[id]/_components/MemberStack';
import { RoomSettings } from '@/app/rooms/[id]/_components/RoomSettings';
import { SequenceControls } from '@/app/rooms/[id]/_components/SequenceControls';
import type { PendingJoinRequest } from '@/features/rooms/api/join-actions';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import type { RoomMemberWithProfile } from '@/features/rooms/types';

type RoomSidebarProps = {
  members: RoomMemberWithProfile[];
  inviteToken: string | null;
  /** 방장에게만 채워진다 */
  joinRequests: PendingJoinRequest[];
};

/**
 * 복기방 오른쪽 고정 사이드바.
 *
 * 잠금 · 방장은 서버 props 가 아니라 `useRoomState` 에서 읽는다.
 * 방장이 잠그거나 위임하면 새로고침 없이 바로 반영되어야 한다.
 */
export function RoomSidebar({ members, inviteToken, joinRequests }: RoomSidebarProps) {
  const { roomId, room, meId, isOwner } = useRoomState();

  return (
    <aside className='flex min-h-0 w-full flex-1 flex-col overflow-y-auto'>
      {/* 판 조작 묶음은 위에, 방 설정 · 참가자 관리는 아래에 붙인다. 내용이 넘쳐 둘이 맞닿으면 위 묶음의 마지막
          구분선과 방 설정의 위 구분선이 겹치도록 1px 당긴다 */}
      <div className='-mb-px flex flex-1 flex-col'>
        {/* 참가자 아바타 줄. 오른쪽 여백은 위에 떠 있는 사이드바 토글 버튼 자리다 (모바일 세로에서는 토글이 없다) */}
        <div className='flex h-16 shrink-0 items-center border-b border-border pl-4 md:pr-14 landscape:pr-14'>
          <MemberStack members={members} meId={meId} />
        </div>

        <JoinRequests roomId={roomId} requests={joinRequests} />

        <BoardModeTools />

        {/* 모바일 세로는 반상 바로 아래에서 수순을 넘길 수 있게 맨 위로 올린다 */}
        <div className='order-first md:order-none landscape:order-none'>
          <SequenceControls />
        </div>
      </div>

      <RoomSettings
        roomId={roomId}
        locked={room.locked}
        members={members}
        inviteToken={inviteToken}
        meId={meId}
        isOwner={isOwner}
      />
    </aside>
  );
}
