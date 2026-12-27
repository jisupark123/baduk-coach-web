import { getSupabase } from '@/shared/lib/supabase/client';
import { getSessionUserId } from '@/shared/lib/supabase/user';

/** 반상 표시 설정. DB 컬럼(`user_board_preferences`)과 1:1 이다. 조회는 `getBoardPreferences`(api/queries.ts) */
export type BoardPreferences = {
  mainSequenceNumbers: boolean;
  variationSequenceNumbers: boolean;
  variationActorColors: boolean;
};

/** 내 반상 표시 설정 저장. 처음 저장하면 행이 생긴다 */
export async function saveBoardPreferences(preferences: BoardPreferences) {
  const supabase = getSupabase();
  const userId = await getSessionUserId();

  if (!userId) return { ok: false as const, error: 'unauthenticated' };

  const { error } = await supabase.from('user_board_preferences').upsert({
    user_id: userId,
    main_sequence_numbers: preferences.mainSequenceNumbers,
    variation_sequence_numbers: preferences.variationSequenceNumbers,
    variation_actor_colors: preferences.variationActorColors,
    updated_at: new Date().toISOString(),
  });

  if (error) return { ok: false as const, error: error.message };

  return { ok: true as const };
}
