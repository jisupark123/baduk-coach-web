import { notFound, redirect } from 'next/navigation';

import { BoardStage } from '@/app/rooms/[id]/_components/BoardStage';
import { RoomSidebar } from '@/app/rooms/[id]/_components/RoomSidebar';
import { TruncateDialog } from '@/app/rooms/[id]/_components/TruncateDialog';
import { UploadApprovalDialog } from '@/app/rooms/[id]/_components/UploadApprovalDialog';
import { getRoomOps } from '@/features/rooms/api/board-queries';
import { getPendingJoinRequests } from '@/features/rooms/api/join-actions';
import { getRoomDetail } from '@/features/rooms/api/queries';
import { getPendingUpload } from '@/features/rooms/api/upload-actions';
import { BoardProvider } from '@/features/rooms/board/BoardProvider';
import { RoomChannelProvider } from '@/features/rooms/realtime/RoomChannelProvider';
import { RoomStateProvider } from '@/features/rooms/realtime/RoomStateProvider';
import { SgfUploadProvider } from '@/features/rooms/upload/SgfUploadProvider';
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
  const [pendingUpload, joinRequests, ops] = await Promise.all([
    isOwner ? getPendingUpload(room.id) : null,
    isOwner ? getPendingJoinRequests(room.id) : [],
    getRoomOps(room.id),
  ]);
  const pending = pendingUpload?.requesterId === meId ? null : pendingUpload;

  const myRole = members.find((member) => member.userId === meId)?.role ?? 'viewer';

  return (
    // 방 채널은 여기 한 번만 열린다 — 커서 · 참가자 Presence · 수순 동기화가 모두 이 채널을 탄다
    <RoomChannelProvider roomId={room.id} meId={meId}>
      <RoomStateProvider room={room} myRole={myRole}>
        <BoardProvider boardSize={room.board_size} initialOps={ops}>
          <SgfUploadProvider hasExistingGame={ops.length > 0 || Boolean(room.sgf_meta)}>
            <div className='flex h-svh overflow-hidden bg-background text-foreground'>
              {/* 반상. 판 전체가 SGF 드롭 영역이기도 하다 */}
              <main className='flex flex-1 items-center justify-center p-8'>
                <BoardStage members={members} />
              </main>

              <RoomSidebar members={members} inviteToken={inviteToken} joinRequests={joinRequests} />
            </div>

            <TruncateDialog />
            {pending && <UploadApprovalDialog roomId={room.id} pending={pending} hasExistingGame={ops.length > 0} />}
          </SgfUploadProvider>
        </BoardProvider>
      </RoomStateProvider>
    </RoomChannelProvider>
  );
}
