'use client';

import { BoardHint } from '@/app/rooms/_components/BoardHint';
import { BoardStage } from '@/app/rooms/_components/BoardStage';
import { ConnectionBanner } from '@/app/rooms/_components/ConnectionBanner';
import { OwnerChangeNotice } from '@/app/rooms/_components/OwnerChangeNotice';
import { RoomActivity } from '@/app/rooms/_components/RoomActivity';
import { RoomShell } from '@/app/rooms/_components/RoomShell';
import { RoomSidebar } from '@/app/rooms/_components/RoomSidebar';
import { TruncateDialog } from '@/app/rooms/_components/TruncateDialog';
import { UploadApprovalDialog } from '@/app/rooms/_components/UploadApprovalDialog';
import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import type { RoomEntry } from '@/features/rooms/api/room-query';
import { BoardDisplayProvider } from '@/features/rooms/board/BoardDisplayProvider';
import { BoardProvider } from '@/features/rooms/board/BoardProvider';
import { CursorTransportProvider } from '@/features/rooms/realtime/CursorTransportProvider';
import { RoomChannelProvider } from '@/features/rooms/realtime/RoomChannelProvider';
import { RoomStateProvider } from '@/features/rooms/realtime/RoomStateProvider';
import { SgfUploadProvider } from '@/features/rooms/upload/SgfUploadProvider';
import { VariationProvider } from '@/features/rooms/variation/VariationProvider';

type JoinedRoomProps = {
  entry: Extract<RoomEntry, { status: 'joined' }>;
  /** 나가는 동안 방을 다시 읽지 않게 한다 */
  setExiting: (exiting: boolean) => void;
};

/** 방 화면. 방을 다시 읽으면 화면을 새로 만들지 않고 값만 바뀐다 */
export function JoinedRoom({ entry, setExiting }: JoinedRoomProps) {
  const { detail, pendingUpload, joinRequests, ops, boardPreferences } = entry;
  const { room, members, inviteToken, meId, isOwner } = detail;

  // 방장에게만 승인 다이얼로그를 띄운다. 방장 본인이 올린 건은 드롭 쪽 확인창을 이미 거쳤으므로 제외한다.
  const pending = pendingUpload?.requesterId === meId ? null : pendingUpload;
  const myRole = members.find((member) => member.userId === meId)?.role ?? 'viewer';

  return (
    // 방 채널은 여기 한 번만 열린다 — 커서 · 참가자 Presence · 수순 동기화가 모두 이 채널을 탄다
    <RoomChannelProvider roomId={room.id} meId={meId}>
      {/* 커서 통로(릴레이 소켓 포함)도 방 화면에 하나만 만든다 */}
      <CursorTransportProvider>
        <RoomStateProvider room={room} myRole={myRole} setExiting={setExiting}>
          <BoardProvider boardSize={room.board_size} initialOps={ops}>
            {/* 변화도는 원본 수순 위에 얹히므로 BoardProvider 안이어야 한다 */}
            <VariationProvider members={members}>
              <SgfUploadProvider boardSize={room.board_size} hasExistingGame={ops.length > 0 || Boolean(room.sgf_meta)}>
                {/* 반상 표시 설정(수순 표시 등)은 유저별로 저장된 내 화면 전용 옵션이다 — 반상과 설정 모달이 함께 읽는다 */}
                <BoardDisplayProvider initial={boardPreferences}>
                  <RoomShell
                    board={<BoardStage members={members} />}
                    hint={<BoardHint />}
                    sidebar={<RoomSidebar members={members} inviteToken={inviteToken} joinRequests={joinRequests} />}
                  />
                </BoardDisplayProvider>

                <TrackOnMount
                  event={{
                    kind: 'room_entered',
                    props: {
                      role: isOwner ? 'owner' : myRole === 'viewer' ? 'viewer' : 'editor',
                      member_count: members.length,
                      board_size: room.board_size,
                    },
                  }}
                />
                <ConnectionBanner />
                <OwnerChangeNotice members={members} />
                <RoomActivity />
                <TruncateDialog />
                {pending && (
                  <UploadApprovalDialog
                    roomId={room.id}
                    boardSize={room.board_size}
                    pending={pending}
                    hasExistingGame={ops.length > 0}
                  />
                )}
              </SgfUploadProvider>
            </VariationProvider>
          </BoardProvider>
        </RoomStateProvider>
      </CursorTransportProvider>
    </RoomChannelProvider>
  );
}
