import { refreshRoom } from '@/features/rooms/api/room-query';
import { BOARD_SIZES, type BoardSize, DEFAULT_BOARD_SIZE } from '@/features/rooms/types';
import { getSupabase } from '@/shared/lib/supabase/client';
import { getSessionUserId } from '@/shared/lib/supabase/user';

/**
 * 방 생성. 만든 방의 ID 를 돌려준다.
 * 방 · 방장 멤버 · 초대 토큰은 create_room RPC 안에서 한 트랜잭션으로 만들어진다.
 */
export async function createRoom(rawSize: number) {
  const boardSize: BoardSize = BOARD_SIZES.includes(rawSize as BoardSize) ? (rawSize as BoardSize) : DEFAULT_BOARD_SIZE;

  const { data: roomId, error } = await getSupabase().rpc('create_room', {
    // 방 제목은 받지 않는다 — 참가자에게 보여 주지 않으므로 RPC 기본값('새 복기실')이 그대로 들어간다
    p_board_size: boardSize,
  });

  if (error || !roomId) {
    return {
      ok: false as const,
      error: error?.message.includes('guest_forbidden') ? ('guest' as const) : ('other' as const),
    };
  }

  return { ok: true as const, roomId };
}

/** 방장 위임. 조건부 UPDATE 라 동시에 시도해도 하나만 성공한다. */
export async function transferOwnership(roomId: string, newOwnerId: string) {
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('transfer_room_ownership', {
    p_room_id: roomId,
    p_new_owner: newOwnerId,
  });

  if (error) return { ok: false as const, error: error.message };

  await refreshRoom(roomId);

  return { ok: Boolean(data) as boolean };
}

/** 멤버 추방. RLS 의 "본인 퇴장 · 방장 추방" DELETE 정책이 권한을 판정한다. */
export async function kickMember(roomId: string, userId: string) {
  const supabase = getSupabase();

  const { error } = await supabase.from('room_members').delete().eq('room_id', roomId).eq('user_id', userId);

  if (error) return { ok: false as const, error: error.message };

  await refreshRoom(roomId);

  return { ok: true as const };
}

/**
 * 방 나가기. leave_room RPC 가 한 트랜잭션으로 처리한다.
 * 방장이 나가면 `newOwnerId`(없거나 부적격이면 가장 먼저 들어온 멤버)에게 방장이 넘어가고,
 * 혼자 남은 방이면 방이 삭제된다. 화면을 옮기는 것은 부르는 쪽이 한다.
 */
export async function leaveRoom(roomId: string, newOwnerId?: string) {
  const { error } = await getSupabase().rpc('leave_room', {
    p_room_id: roomId,
    ...(newOwnerId ? { p_new_owner: newOwnerId } : {}),
  });

  if (error) return { ok: false as const, error: error.message };

  return { ok: true as const };
}

/**
 * 방장 전용 rooms 컬럼 하나를 바꾼다.
 * owner_id 조건 때문에 방장이 아니면 0행 → 조용히 무시된다.
 */
async function updateOwnedRoom(roomId: string, patch: { locked: boolean } | { edit_mode: boolean }) {
  const supabase = getSupabase();
  const userId = await getSessionUserId();

  if (!userId) return { ok: false as const, error: 'unauthenticated' };

  const { error } = await supabase.from('rooms').update(patch).eq('id', roomId).eq('owner_id', userId);

  if (error) return { ok: false as const, error: error.message };

  await refreshRoom(roomId);

  return { ok: true as const };
}

/** 잠금 토글. 방장만 — DB 의 rooms_guard_columns 트리거가 최종 관문이다. */
export async function setRoomLocked(roomId: string, locked: boolean) {
  return updateOwnedRoom(roomId, { locked });
}

/**
 * 착수 토글. 방장만 — DB 의 rooms_guard_columns 트리거가 최종 관문이고
 * 여기 owner_id 조건은 어긋난 요청을 미리 걸러 트리거 예외를 피한다.
 */
export async function setRoomEditMode(roomId: string, editMode: boolean) {
  return updateOwnedRoom(roomId, { edit_mode: editMode });
}
