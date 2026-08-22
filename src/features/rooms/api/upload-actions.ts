'use server';

import { revalidatePath } from 'next/cache';

import { MAX_SGF_BYTES } from '@/features/rooms/sgf';
import { createClient } from '@/shared/lib/supabase/server';

/**
 * SGF 업로드 요청 등록.
 *
 * 방장이든 아니든 요청 행을 한 번 거친다 — 원문을 한 곳에만 두면
 * "누가 올렸는지 · 무엇으로 교체됐는지"의 출처가 하나로 유지된다.
 * 방장 본인의 업로드는 곧바로 approveSgfUpload 로 이어진다 (확인창은 클라이언트가 띄운다).
 */
export async function submitSgfUpload(roomId: string, fileName: string, sgfContent: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false as const, error: 'unauthenticated' };

  if (new TextEncoder().encode(sgfContent).length > MAX_SGF_BYTES) {
    return { ok: false as const, error: 'too_large' };
  }

  const { data, error } = await supabase
    .from('room_upload_requests')
    .insert({
      room_id: roomId,
      requester_id: user.id,
      file_name: fileName,
      sgf_content: sgfContent,
      status: 'pending',
    })
    .select('id')
    .single();

  // 부분 유니크 인덱스(방당 pending 1건) 위반 — 이미 검토 중인 요청이 있다
  if (error?.code === '23505') return { ok: false as const, error: 'already_pending' };
  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const, requestId: data.id };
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

/**
 * 업로드 요청 허용. 방장만 (RLS 의 "방장만 업로드 요청 처리" UPDATE 정책).
 *
 * TODO(M6): 여기서 sgf_content 를 파싱해 board_ops 로 펼치고
 *           rooms.sgf_meta · edit_mode(false) · view_index(0) 를 갱신한다.
 *           파싱은 @sabaki/sgf 로 하며 M4 의 board_ops 스키마가 선행이다.
 */
export async function approveSgfUpload(roomId: string, requestId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from('room_upload_requests')
    .update({ status: 'approved', resolved_at: new Date().toISOString() })
    .eq('id', requestId)
    .eq('status', 'pending');

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}

/** 업로드 요청 거부. 방장만. */
export async function rejectSgfUpload(roomId: string, requestId: string) {
  const supabase = await createClient();

  const { error } = await supabase
    .from('room_upload_requests')
    .update({ status: 'rejected', resolved_at: new Date().toISOString() })
    .eq('id', requestId)
    .eq('status', 'pending');

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}
