import { refreshRoom } from '@/features/rooms/api/room-query';
import { getSupabase } from '@/shared/lib/supabase/client';
import { getSessionUserId } from '@/shared/lib/supabase/user';

export type JoinRequestStatus = 'pending' | 'approved' | 'rejected';

/**
 * 초대 토큰으로 입장 요청.
 * 이미 멤버면 승인 없이 바로 들어간다(`joined`). 아니면 대기열에 올라간다(`pending`).
 */
export async function requestJoin(token: string) {
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('join_room_by_invite', { p_token: token });

  if (error) return { ok: false as const, error: error.message };

  const result = data as { status: 'joined' | 'pending'; room_id: string };

  return { ok: true as const, ...result };
}

/**
 * 방 ID 로 재입장 요청. 자리를 오래 비워 내보내진 사람만 쓸 수 있다 (`request_room_rejoin`).
 * 초대 링크는 방장만 볼 수 있어, 내보내진 사람은 링크 없이 방 화면에서 바로 요청한다.
 */
export async function requestRejoin(roomId: string) {
  const supabase = getSupabase();

  const { data, error } = await supabase.rpc('request_room_rejoin', { p_room_id: roomId });

  if (error) return { ok: false as const, error: error.message };

  const result = data as { status: 'joined' | 'pending'; room_id: string };

  return { ok: true as const, ...result };
}

/**
 * 내 입장 요청의 현재 상태.
 * 요청자는 아직 멤버가 아니라 방 채널을 구독할 수 없으므로 대기 화면이 이 값을 폴링한다.
 * 방이나 요청이 사라졌으면 null 이다. 읽지 못한 것은 사라진 것과 다르므로 던진다.
 */
export async function getMyJoinStatus(roomId: string): Promise<JoinRequestStatus | 'joined' | null> {
  const supabase = getSupabase();
  const userId = await getSessionUserId();

  if (!userId) return null;

  const { data: member, error: memberError } = await supabase
    .from('room_members')
    .select('user_id')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .maybeSingle();

  if (memberError) throw new Error(`참가 여부를 읽지 못했습니다: ${memberError.message}`);
  if (member) return 'joined';

  const { data, error } = await supabase
    .from('room_join_requests')
    .select('status')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`입장 요청을 읽지 못했습니다: ${error.message}`);

  return (data?.status as JoinRequestStatus | undefined) ?? null;
}

/** 대기 중인 입장 요청 한 건. 조회는 `getPendingJoinRequests`(api/queries.ts) */
export type PendingJoinRequest = {
  id: string;
  userId: string;
  nickname: string;
  avatarUrl: string | null;
  createdAt: string;
};

/** 입장 허용. 정원 검사는 RPC 안에서 이 시점에 이뤄진다. */
export async function approveJoin(roomId: string, requestId: string) {
  const supabase = getSupabase();

  const { error } = await supabase.rpc('approve_join_request', { p_request_id: requestId });

  if (error) {
    return {
      ok: false as const,
      error: error.message.includes('room_full') ? 'room_full' : error.message,
    };
  }

  await refreshRoom(roomId);

  return { ok: true as const };
}

/** 입장 거부. 거부당한 사람은 링크를 다시 눌러 재요청할 수 있다. */
export async function rejectJoin(roomId: string, requestId: string) {
  const supabase = getSupabase();

  const { error } = await supabase.rpc('reject_join_request', { p_request_id: requestId });

  if (error) return { ok: false as const, error: error.message };

  await refreshRoom(roomId);

  return { ok: true as const };
}
