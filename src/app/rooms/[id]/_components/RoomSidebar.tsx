import { JoinRequests } from '@/app/rooms/[id]/_components/JoinRequests';
import { MemberStack } from '@/app/rooms/[id]/_components/MemberStack';
import { RoomSettings } from '@/app/rooms/[id]/_components/RoomSettings';
import type { PendingJoinRequest } from '@/features/rooms/api/join-actions';
import type { RoomMemberWithProfile } from '@/features/rooms/types';

type RoomSidebarProps = {
  roomId: string;
  title: string;
  locked: boolean;
  members: RoomMemberWithProfile[];
  inviteToken: string | null;
  meId: string;
  isOwner: boolean;
  /** 방장에게만 채워진다 */
  joinRequests: PendingJoinRequest[];
};

/**
 * 복기방 오른쪽 고정 사이드바.
 * 기보가 없는 Empty State 에서는 참가자 · 방 설정만 보인다.
 * 대국자 / 바둑판 도구 / 수순 이동 섹션은 기보가 올라온 뒤에 붙는다 (M4·M6).
 */
export function RoomSidebar({
  roomId,
  title,
  locked,
  members,
  inviteToken,
  meId,
  isOwner,
  joinRequests,
}: RoomSidebarProps) {
  return (
    <aside className='flex w-80 shrink-0 flex-col border-l border-border bg-card'>
      {/* 참가자 아바타 줄 */}
      <div className='flex h-16 shrink-0 items-center border-b border-border px-4'>
        <MemberStack members={members} meId={meId} />
      </div>

      <div className='border-b border-border px-4 py-3'>
        <h1 className='truncate text-sm font-medium' title={title}>
          {title}
        </h1>
      </div>

      <JoinRequests roomId={roomId} requests={joinRequests} />

      <RoomSettings
        roomId={roomId}
        locked={locked}
        members={members}
        inviteToken={inviteToken}
        meId={meId}
        isOwner={isOwner}
      />
    </aside>
  );
}
