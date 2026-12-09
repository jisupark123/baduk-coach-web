'use server';

import { createClient } from '@/shared/lib/supabase/server';

/** 반상 표시 설정. DB 컬럼(`user_board_preferences`)과 1:1 이다 */
export type BoardPreferences = {
  mainSequenceNumbers: boolean;
  variationSequenceNumbers: boolean;
  variationActorColors: boolean;
};

/** 행이 없을 때의 기본값 — SQL 컬럼 default 와 맞춰야 한다 */
const DEFAULT_PREFERENCES: BoardPreferences = {
  mainSequenceNumbers: false,
  variationSequenceNumbers: false,
  variationActorColors: true,
};

/** 내 반상 표시 설정. 아직 바꾼 적이 없으면(행 없음) 기본값이다 */
export async function getBoardPreferences(): Promise<BoardPreferences> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return DEFAULT_PREFERENCES;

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

/** 내 반상 표시 설정 저장. 처음 저장하면 행이 생긴다 */
export async function saveBoardPreferences(preferences: BoardPreferences) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false as const, error: 'unauthenticated' };

  const { error } = await supabase.from('user_board_preferences').upsert({
    user_id: user.id,
    main_sequence_numbers: preferences.mainSequenceNumbers,
    variation_sequence_numbers: preferences.variationSequenceNumbers,
    variation_actor_colors: preferences.variationActorColors,
    updated_at: new Date().toISOString(),
  });

  if (error) return { ok: false as const, error: error.message };

  return { ok: true as const };
}
