'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { BOARD_SIZES, type BoardSize } from '@/features/rooms/types';
import { createClient } from '@/shared/lib/supabase/server';

/**
 * 방 생성 → 바로 방으로 진입.
 * 방 · 방장 멤버 · 초대 토큰은 create_room RPC 안에서 한 트랜잭션으로 만들어진다.
 */
export async function createRoom(formData: FormData) {
  const supabase = await createClient();

  const title = (formData.get('title') as string | null)?.trim();
  const rawSize = Number(formData.get('boardSize'));
  const boardSize: BoardSize = BOARD_SIZES.includes(rawSize as BoardSize) ? (rawSize as BoardSize) : 19;

  const { data: roomId, error } = await supabase.rpc('create_room', {
    // 비우면 RPC 안에서 '새 복기실' 이 기본값으로 붙는다
    ...(title ? { p_title: title } : {}),
    p_board_size: boardSize,
  });

  if (error || !roomId) {
    // 게스트(guest_forbidden) · 일시적 실패 모두 홈에서 안내한다
    redirect(`/?error=${error?.message.includes('guest_forbidden') ? 'guest' : 'create'}`);
  }

  redirect(`/rooms/${roomId}`);
}

/** 방장 위임. 조건부 UPDATE 라 동시에 시도해도 하나만 성공한다. */
export async function transferOwnership(roomId: string, newOwnerId: string) {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc('transfer_room_ownership', {
    p_room_id: roomId,
    p_new_owner: newOwnerId,
  });

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: Boolean(data) as boolean };
}

/** 멤버 추방. RLS 의 "본인 퇴장 · 방장 추방" DELETE 정책이 권한을 판정한다. */
export async function kickMember(roomId: string, userId: string) {
  const supabase = await createClient();

  const { error } = await supabase.from('room_members').delete().eq('room_id', roomId).eq('user_id', userId);

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}

/**
 * 방 나가기. leave_room RPC 가 한 트랜잭션으로 처리한다.
 * 방장이 나가면 `newOwnerId`(없거나 부적격이면 가장 먼저 들어온 멤버)에게 방장이 넘어가고,
 * 혼자 남은 방이면 방이 삭제된다. 성공하면 홈으로 이동한다.
 */
export async function leaveRoom(roomId: string, newOwnerId?: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { error } = await supabase.rpc('leave_room', {
    p_room_id: roomId,
    ...(newOwnerId ? { p_new_owner: newOwnerId } : {}),
  });

  if (error) return { ok: false as const, error: error.message };

  redirect('/');
}

/** 방 삭제. 방장만 — 0행이면 방장이 아니거나 이미 없는 방이다. 기보 · 멤버는 FK cascade 로 함께 지워진다. */
export async function deleteRoom(roomId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data, error } = await supabase.from('rooms').delete().eq('id', roomId).eq('owner_id', user.id).select('id');

  if (error) return { ok: false as const, error: error.message };
  if (data.length === 0) return { ok: false as const, error: 'forbidden' };

  redirect('/');
}

/** 잠금 토글. 방장만 — RLS 가 아니라 여기서 방장 여부를 판정한다. */
export async function setRoomLocked(roomId: string, locked: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false as const, error: 'unauthenticated' };

  const { error } = await supabase.from('rooms').update({ locked }).eq('id', roomId).eq('owner_id', user.id); // 방장이 아니면 0행 → 조용히 무시된다

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}

/**
 * 착수 토글. 방장만 — DB 의 rooms_guard_columns 트리거가 최종 관문이고
 * 여기 owner_id 조건은 어긋난 요청을 미리 걸러 트리거 예외를 피한다.
 */
export async function setRoomEditMode(roomId: string, editMode: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false as const, error: 'unauthenticated' };

  const { error } = await supabase
    .from('rooms')
    .update({ edit_mode: editMode })
    .eq('id', roomId)
    .eq('owner_id', user.id);

  if (error) return { ok: false as const, error: error.message };

  revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}
