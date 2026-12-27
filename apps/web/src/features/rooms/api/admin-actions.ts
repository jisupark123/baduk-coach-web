import { queryClient } from '@/shared/lib/query-client';
import { getSupabase } from '@/shared/lib/supabase/client';

/** 복기방 삭제. 관리자가 아니면 RPC 가 거부한다. 그사이 정리돼 이미 없는 방이면 지운 것으로 본다 */
export async function deleteRoomAsAdmin(roomId: string): Promise<{ ok: boolean }> {
  const supabase = getSupabase();
  const { error } = await supabase.rpc('admin_delete_room', { p_room_id: roomId });

  if (error) return { ok: false };

  await queryClient.invalidateQueries({ queryKey: ['admin', 'rooms'] });

  return { ok: true };
}
