import 'server-only';

/**
 * 서버 페이지에서만 부르는 조회 함수 모음.
 * 'use server' 파일에 두면 클라이언트가 부를 수 있는 서버 액션 엔드포인트로 노출되므로 server-only 모듈에 모은다.
 * 클라이언트가 폴링하는 조회(getMyJoinStatus 등)는 서버 액션이어야 하므로 여기 두지 않는다.
 */

import type { BoardPreferences } from '@/features/rooms/api/board-preferences';
import type { PendingJoinRequest } from '@/features/rooms/api/join-actions';
import type { Room, RoomMemberWithProfile } from '@/features/rooms/types';
import { createClient, getCurrentUser } from '@/shared/lib/supabase/server';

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
  const user = await getCurrentUser();

  if (!user) return null;

  const supabase = await createClient();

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

/**
 * 멤버가 아닌 내가 이 방에 다시 들어올 수 있는 상태인가.
 * 신호가 멤버 유예 시간 이상 끊겨 내보내진 사람만 해당한다 (`private.expire_idle_members`).
 * `expired` = 재입장을 요청할 수 있다 · `pending` = 이미 요청해 방장 승인을 기다린다 · `null` = 해당 없음
 */
export async function getRoomReentry(roomId: string): Promise<'expired' | 'pending' | null> {
  const user = await getCurrentUser();

  if (!user) return null;

  const supabase = await createClient();

  const { data: expired, error } = await supabase.rpc('is_expired_room_member', { p_room_id: roomId });

  // 잘못된 방 ID(uuid 아님) · 일시적 실패 모두 not-found 로 넘긴다
  if (error || !expired) return null;

  const { data: pending } = await supabase
    .from('room_join_requests')
    .select('id')
    .eq('room_id', roomId)
    .eq('user_id', user.id)
    .eq('status', 'pending')
    .maybeSingle();

  return pending ? 'pending' : 'expired';
}

/** 방장이 처리해야 할 대기 중인 입장 요청 목록 (오래된 순) */
export async function getPendingJoinRequests(roomId: string): Promise<PendingJoinRequest[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from('room_join_requests')
    .select('id, user_id, created_at, profiles!inner(nickname, avatar_url)')
    .eq('room_id', roomId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true });

  return (
    data?.map((row) => ({
      id: row.id,
      userId: row.user_id,
      nickname: row.profiles.nickname,
      avatarUrl: row.profiles.avatar_url,
      createdAt: row.created_at,
    })) ?? []
  );
}

/** 대기 중인 요청 조회. 방장은 승인 다이얼로그, 나머지는 "검토 중" 안내에 쓴다. */
export async function getPendingUpload(roomId: string) {
  const supabase = await createClient();

  const { data } = await supabase
    .from('room_upload_requests')
    .select('id, file_name, requester_id, created_at, profiles!inner(nickname)')
    .eq('room_id', roomId)
    .eq('status', 'pending')
    .maybeSingle();

  if (!data) return null;

  return {
    id: data.id,
    fileName: data.file_name,
    requesterId: data.requester_id,
    requesterNickname: data.profiles.nickname,
    createdAt: data.created_at,
  };
}

/** 행이 없을 때의 기본값 — SQL 컬럼 default 와 맞춰야 한다 */
const DEFAULT_PREFERENCES: BoardPreferences = {
  mainSequenceNumbers: false,
  variationSequenceNumbers: false,
  variationActorColors: false,
};

/** 내 반상 표시 설정. 아직 바꾼 적이 없으면(행 없음) 기본값이다 */
export async function getBoardPreferences(): Promise<BoardPreferences> {
  const user = await getCurrentUser();

  if (!user) return DEFAULT_PREFERENCES;

  const supabase = await createClient();

  const { data } = await supabase
    .from('user_board_preferences')
    .select('main_sequence_numbers, variation_sequence_numbers, variation_actor_colors')
    .eq('user_id', user.id)
    .maybeSingle();

  // 조회 실패는 기본값으로 보여 준다 — 보기 옵션 때문에 방 입장을 막을 이유가 없다
  if (!data) return DEFAULT_PREFERENCES;

  return {
    mainSequenceNumbers: data.main_sequence_numbers,
    variationSequenceNumbers: data.variation_sequence_numbers,
    variationActorColors: data.variation_actor_colors,
  };
}
