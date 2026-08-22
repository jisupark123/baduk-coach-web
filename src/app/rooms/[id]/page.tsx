import { notFound, redirect } from 'next/navigation';

import { RoomSidebar } from '@/app/rooms/[id]/_components/RoomSidebar';
import { SgfDropZone } from '@/app/rooms/[id]/_components/SgfDropZone';
import { UploadApprovalDialog } from '@/app/rooms/[id]/_components/UploadApprovalDialog';
import { getPendingJoinRequests } from '@/features/rooms/api/join-actions';
import { getRoomDetail } from '@/features/rooms/api/queries';
import { getPendingUpload } from '@/features/rooms/api/upload-actions';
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

  // 방장에게만 승인 다이얼로그를 띄운다. 나머지는 드롭존 자리에서 "검토 중" 안내를 본다.
  // 방장 본인이 올린 건은 드롭존 쪽 확인창을 이미 거쳤으므로 여기서 다시 묻지 않는다.
  const [pendingUpload, joinRequests] = isOwner
    ? await Promise.all([getPendingUpload(room.id), getPendingJoinRequests(room.id)])
    : [null, []];
  const pending = pendingUpload?.requesterId === meId ? null : pendingUpload;

  const hasExistingGame = Boolean(room.sgf_meta);

  return (
    <div className='flex h-svh overflow-hidden bg-background text-foreground'>
      {/* 반상 영역. 기보가 아직 없으므로 Empty State (SGF 드롭존) 이 자리를 채운다 */}
      <main className='flex flex-1 items-center justify-center p-8'>
        <SgfDropZone
          roomId={room.id}
          boardSize={room.board_size}
          canUpload={!room.locked || isOwner}
          isOwner={isOwner}
          hasExistingGame={hasExistingGame}
        />
      </main>

      {pending && <UploadApprovalDialog roomId={room.id} pending={pending} hasExistingGame={hasExistingGame} />}

      <RoomSidebar
        roomId={room.id}
        title={room.title}
        locked={room.locked}
        members={members}
        inviteToken={inviteToken}
        meId={meId}
        isOwner={isOwner}
        joinRequests={joinRequests}
      />
    </div>
  );
}
