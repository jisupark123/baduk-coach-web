import { queryOptions } from '@tanstack/react-query';

import { getRoomOps } from '@/features/rooms/api/board-queries';
import {
  getBoardPreferences,
  getPendingJoinRequests,
  getPendingUpload,
  getRoomDetail,
  getRoomReentry,
} from '@/features/rooms/api/queries';
import { queryClient } from '@/shared/lib/query-client';
import { getCurrentUser } from '@/shared/lib/supabase/user';

/** 방 화면이 처음 그려지는 데 필요한 것을 한 번에 읽는다. 들어갈 수 없으면 그 이유를 돌려준다 */
async function loadRoom(roomId: string) {
  const user = await getCurrentUser();

  if (!user) return { status: 'signed_out' as const };

  const detail = await getRoomDetail(roomId, user.id);

  if (!detail) {
    // 자리를 오래 비워 내보내진 사람에게는 재입장 요청 화면을 보여 준다
    const reentry = await getRoomReentry(roomId, user.id);

    if (reentry) return { status: 'expired' as const, isRequested: reentry === 'pending' };

    // 멤버가 아니면 RLS 가 방을 감춘다 — 존재 여부 자체를 노출하지 않는다
    return { status: 'unavailable' as const };
  }

  const { isOwner } = detail;
  const [pendingUpload, joinRequests, ops, boardPreferences] = await Promise.all([
    isOwner ? getPendingUpload(roomId) : null,
    isOwner ? getPendingJoinRequests(roomId) : [],
    getRoomOps(roomId),
    getBoardPreferences(user.id),
  ]);

  return { status: 'joined' as const, detail, pendingUpload, joinRequests, ops, boardPreferences };
}

export type RoomEntry = Awaited<ReturnType<typeof loadRoom>>;

export const roomQuery = (roomId: string) =>
  queryOptions({
    queryKey: ['room', roomId],
    queryFn: () => loadRoom(roomId),
    // 다시 들어올 때 지난번 판이 잠깐 보이지 않게, 방을 떠나면 바로 버린다
    gcTime: 0,
  });

/** 방 화면의 내용(참가자 · 입장 요청 · 업로드 요청 등)을 다시 읽는다. 오프라인이면 연결이 돌아온 뒤에 읽는다 */
export const refreshRoom = (roomId: string) => queryClient.invalidateQueries({ queryKey: roomQuery(roomId).queryKey });
