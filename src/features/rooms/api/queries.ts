import 'server-only';

import type { Room, RoomListItem, RoomMemberWithProfile } from '@/features/rooms/types';
import { createClient } from '@/shared/lib/supabase/server';

/**
 * 내가 속한 방 목록. 공개 방 목록은 두지 않는다 (확정 사항).
 * RLS 가 이미 "멤버인 방"으로 좁히지만, room_members 를 기준으로 읽어야 멤버 수를 같이 셀 수 있다.
 */
export async function getMyRooms(): Promise<RoomListItem[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data } = await supabase
    .from('room_members')
    .select('room_id, rooms!inner(id, title, board_size, owner_id, created_at)')
    .eq('user_id', user.id)
    .order('joined_at', { ascending: false });

  if (!data?.length) return [];

  // 멤버 수는 한 번에 세어 N+1 을 피한다
  const roomIds = data.map((row) => row.room_id);
  const { data: memberRows } = await supabase.from('room_members').select('room_id').in('room_id', roomIds);

  const counts = new Map<string, number>();

  memberRows?.forEach((row) => counts.set(row.room_id, (counts.get(row.room_id) ?? 0) + 1));

  return data.map(({ rooms: room }) => ({
    id: room.id,
    title: room.title,
    boardSize: room.board_size,
    memberCount: counts.get(room.id) ?? 1,
    isOwner: room.owner_id === user.id,
    createdAt: room.created_at,
  }));
}

export type RoomDetail = {
  room: Room;
  members: RoomMemberWithProfile[];
  /** 초대 링크 토큰. **방장만** 읽을 수 있다 (RLS). 비방장에게는 항상 null */
  inviteToken: string | null;
  meId: string;
  isOwner: boolean;
};

/**
 * 방 상세. 멤버가 아니면 RLS 가 방을 감추므로 null 이 된다.
 */
export async function getRoomDetail(roomId: string): Promise<RoomDetail | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: room } = await supabase.from('rooms').select('*').eq('id', roomId).maybeSingle();

  if (!room) return null;

  const [{ data: memberRows }, { data: invite }] = await Promise.all([
    supabase
      .from('room_members')
      .select('user_id, color, role, profiles!inner(nickname, avatar_url)')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true }),
    supabase.from('room_invites').select('token').eq('room_id', roomId).maybeSingle(),
  ]);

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
