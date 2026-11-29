'use client';

import { BoardTools } from '@/app/rooms/[id]/_components/BoardTools';
import { JoinRequests } from '@/app/rooms/[id]/_components/JoinRequests';
import { MemberStack } from '@/app/rooms/[id]/_components/MemberStack';
import { RoomSettings } from '@/app/rooms/[id]/_components/RoomSettings';
import { SequenceControls } from '@/app/rooms/[id]/_components/SequenceControls';
import { VariationTools } from '@/app/rooms/[id]/_components/VariationTools';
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
 * 제목 · 잠금 · 방장은 서버 props 가 아니라 `useRoomState` 에서 읽는다.
 * 방장이 잠그거나 위임하면 새로고침 없이 바로 반영되어야 한다.
 */
export function RoomSidebar({ members, inviteToken, joinRequests }: RoomSidebarProps) {
  const { roomId, room, meId, isOwner } = useRoomState();

  return (
    <aside className='flex min-h-0 w-full flex-1 flex-col overflow-y-auto'>
      {/* 참가자 아바타 줄. 오른쪽 여백은 위에 떠 있는 사이드바 토글 버튼 자리다 (모바일 세로에서는 토글이 없다) */}
      <div className='flex h-16 shrink-0 items-center border-b border-border pl-4 md:pr-14 landscape:pr-14'>
        <MemberStack members={members} meId={meId} />
      </div>

      <div className='border-b border-border px-4 py-3'>
        <h1 className='truncate text-sm font-medium' title={room.title}>
          {room.title}
        </h1>
      </div>

      <JoinRequests roomId={roomId} requests={joinRequests} />

      <BoardTools />

      <VariationTools members={members} />

      {/* 모바일 세로는 반상 바로 아래에서 수순을 넘길 수 있게 맨 위로 올린다 */}
      <div className='order-first md:order-none landscape:order-none'>
        <SequenceControls />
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
