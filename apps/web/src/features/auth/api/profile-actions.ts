'use server';

import { revalidatePath } from 'next/cache';

import { NICKNAME_MAX_LENGTH } from '@/features/auth/constants';
import { createClient } from '@/shared/lib/supabase/server';

/**
 * 표시 이름 변경.
 * 게스트는 '게스트 N' 을 자동 배정받으므로 방 안에서 바꿀 길이 필요하다.
 * "본인 프로필 수정" RLS 정책이 남의 이름을 못 건드리게 막는다.
 */
export async function updateNickname(nickname: string, roomId?: string) {
  const trimmed = nickname.trim();

  if (!trimmed) return { ok: false as const, error: 'empty' };
  if (trimmed.length > NICKNAME_MAX_LENGTH) return { ok: false as const, error: 'too_long' };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false as const, error: 'unauthenticated' };

  const { error } = await supabase
    .from('profiles')
    .update({ nickname: trimmed, updated_at: new Date().toISOString() })
    .eq('id', user.id);

  if (error) return { ok: false as const, error: error.message };

  // 내 화면은 즉시, 다른 참가자 화면은 profiles_broadcast 트리거가 갱신시킨다
  if (roomId) revalidatePath(`/rooms/${roomId}`);

  return { ok: true as const };
}
