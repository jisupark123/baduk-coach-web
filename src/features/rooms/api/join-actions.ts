'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/shared/lib/supabase/server';

export type JoinRequestStatus = 'pending' | 'approved' | 'rejected';

/**
 * 초대 토큰으로 입장 요청.
 * 이미 멤버면 승인 없이 바로 들어간다(`joined`). 아니면 대기열에 올라간다(`pending`).
 */
export async function requestJoin(token: string) {
  const supabase = await createClient();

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
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('request_room_rejoin', { p_room_id: roomId });

  if (error) return { ok: false as const, error: error.message };

  const result = data as { status: 'joined' | 'pending'; room_id: string };

  return { ok: true as const, ...result };
}

/**
 * 내 입장 요청의 현재 상태.
 * 요청자는 아직 멤버가 아니라 방 채널을 구독할 수 없으므로 대기 화면이 이 값을 폴링한다.
 */
export async function getMyJoinStatus(roomId: string): Promise<JoinRequestStatus | 'joined' | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: member } = await supabase
    .from('room_members')
    .select('user_id')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .maybeSingle();

  if (member) return 'joined';

  const { data } = await supabase
    .from('room_join_requests')
    .select('status')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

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
  const supabase = await createClient();

  const { error } = await supabase.rpc('approve_join_request', { p_request_id: requestId });

  if (error) {
    return {
      ok: false as const,
      error: error.message.includes('room_full') ? 'room_full' : error.message,
    };
  }

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}

/** 입장 거부. 거부당한 사람은 링크를 다시 눌러 재요청할 수 있다. */
export async function rejectJoin(roomId: string, requestId: string) {
  const supabase = await createClient();

  const { error } = await supabase.rpc('reject_join_request', { p_request_id: requestId });

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}
