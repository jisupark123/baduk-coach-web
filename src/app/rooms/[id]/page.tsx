import { notFound, redirect } from 'next/navigation';

import { BoardHint } from '@/app/rooms/[id]/_components/BoardHint';
import { BoardStage } from '@/app/rooms/[id]/_components/BoardStage';
import { ConnectionBanner } from '@/app/rooms/[id]/_components/ConnectionBanner';
import { OwnerPresence } from '@/app/rooms/[id]/_components/OwnerPresence';
import { RoomActivity } from '@/app/rooms/[id]/_components/RoomActivity';
import { RoomShell } from '@/app/rooms/[id]/_components/RoomShell';
import { RoomSidebar } from '@/app/rooms/[id]/_components/RoomSidebar';
import { TruncateDialog } from '@/app/rooms/[id]/_components/TruncateDialog';
import { UploadApprovalDialog } from '@/app/rooms/[id]/_components/UploadApprovalDialog';
import { getBoardPreferences } from '@/features/rooms/api/board-preferences';
import { getRoomOps } from '@/features/rooms/api/board-queries';
import { getPendingJoinRequests } from '@/features/rooms/api/join-actions';
import { getRoomDetail } from '@/features/rooms/api/queries';
import { getPendingUpload } from '@/features/rooms/api/upload-actions';
import { BoardDisplayProvider } from '@/features/rooms/board/BoardDisplayProvider';
import { BoardProvider } from '@/features/rooms/board/BoardProvider';
import { RoomChannelProvider } from '@/features/rooms/realtime/RoomChannelProvider';
import { RoomStateProvider } from '@/features/rooms/realtime/RoomStateProvider';
import { SgfUploadProvider } from '@/features/rooms/upload/SgfUploadProvider';
import { VariationProvider } from '@/features/rooms/variation/VariationProvider';
import { createClient } from '@/shared/lib/supabase/server';

type RoomPageProps = {
  params: Promise<{ id: string }>;
};

export default async function RoomPage({ params }: RoomPageProps) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect(`/login?next=${encodeURIComponent(`/rooms/${id}`)}`);

  const detail = await getRoomDetail(id);

  // 멤버가 아니면 RLS 가 방을 감춘다 — 존재 여부 자체를 노출하지 않는다
  if (!detail) notFound();

  const { room, members, inviteToken, meId, isOwner } = detail;

  // 방장에게만 승인 다이얼로그를 띄운다. 방장 본인이 올린 건은 드롭 쪽 확인창을 이미 거쳤으므로 제외한다.
  const [pendingUpload, joinRequests, ops, boardPreferences] = await Promise.all([
    isOwner ? getPendingUpload(room.id) : null,
    isOwner ? getPendingJoinRequests(room.id) : [],
    getRoomOps(room.id),
    getBoardPreferences(),
  ]);
  const pending = pendingUpload?.requesterId === meId ? null : pendingUpload;

  const myRole = members.find((member) => member.userId === meId)?.role ?? 'viewer';

  return (
    // 방 채널은 여기 한 번만 열린다 — 커서 · 참가자 Presence · 수순 동기화가 모두 이 채널을 탄다
    <RoomChannelProvider roomId={room.id} meId={meId}>
      <RoomStateProvider room={room} myRole={myRole}>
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

              <ConnectionBanner />
              <OwnerPresence members={members} />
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
    </RoomChannelProvider>
  );
}
