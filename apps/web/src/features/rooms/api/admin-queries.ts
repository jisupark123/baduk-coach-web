import { createClient } from '@/shared/lib/supabase/server';

export type AdminRoom = {
  id: string;
  ownerNickname: string;
  boardSize: number;
  memberCount: number;
  /** 보고 있는 관리자가 이 방의 멤버인가. 멤버가 아니면 방에 들어갈 수 없다 */
  isMember: boolean;
  createdAt: string;
  lastActiveAt: string;
};

/** 열려 있는 모든 복기방. 관리자가 아니면 RPC 가 거부한다 */
export async function getAllRooms(): Promise<AdminRoom[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_rooms');

  if (error) throw new Error(`복기방 목록을 읽지 못했습니다: ${error.message}`);

  return data.map((room) => ({
    id: room.id,
    ownerNickname: room.owner_nickname,
    boardSize: room.board_size,
    memberCount: room.member_count,
    isMember: room.is_member,
    createdAt: room.created_at,
    lastActiveAt: room.last_active_at,
  }));
}
