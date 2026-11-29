import 'server-only';

import type { Room, RoomMemberWithProfile } from '@/features/rooms/types';
import { createClient } from '@/shared/lib/supabase/server';

export type RoomDetail = {
  room: Room;
  members: RoomMemberWithProfile[];
  /** 초대 링크 토큰. **방장만** 읽을 수 있다 (RLS). 비방장에게는 항상 null */
  inviteToken: string | null;
  meId: string;
  isOwner: boolean;
};

/** Postgres invalid_text_representation — uuid 형식이 아닌 id */
const INVALID_UUID_CODE = '22P02';

/**
 * 방 상세. 멤버가 아니면 RLS 가 방을 감추므로 null 이 된다.
 * 잘못된 uuid 도 null(not-found) 이지만, 그 밖의 쿼리 오류(네트워크 등)는 throw 해서 error.tsx 로 보낸다.
 */
export async function getRoomDetail(roomId: string): Promise<RoomDetail | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: room, error: roomError } = await supabase.from('rooms').select('*').eq('id', roomId).maybeSingle();

  if (roomError) {
    if (roomError.code === INVALID_UUID_CODE) return null;

    throw new Error(`방 조회 실패: ${roomError.message}`);
  }

  if (!room) return null;

  const [{ data: memberRows, error: membersError }, { data: invite, error: inviteError }] = await Promise.all([
    supabase
      .from('room_members')
      .select('user_id, color, role, profiles!inner(nickname, avatar_url)')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true }),
    supabase.from('room_invites').select('token').eq('room_id', roomId).maybeSingle(),
  ]);

  if (membersError) throw new Error(`참가자 조회 실패: ${membersError.message}`);
  if (inviteError) throw new Error(`초대 링크 조회 실패: ${inviteError.message}`);

  const members: RoomMemberWithProfile[] =
    memberRows?.map((row) => ({
      userId: row.user_id,
      nickname: row.profiles.nickname,
      avatarUrl: row.profiles.avatar_url,
      color: row.color,
      role: row.role,
      isOwner: row.user_id === room.owner_id,
    })) ?? [];

  return {
    room,
    members,
    inviteToken: invite?.token ?? null,
    meId: user.id,
    isOwner: room.owner_id === user.id,
  };
}
