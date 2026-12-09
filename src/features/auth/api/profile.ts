import { cache } from 'react';

import type { Tables } from '@/shared/lib/supabase/database.types';
import { createClient, getCurrentUser } from '@/shared/lib/supabase/server';

export type Profile = Tables<'profiles'>;

/** 로그인한 사용자의 프로필. 비로그인이면 null. 한 요청 안의 중복 호출은 cache로 합친다 */
export const getMyProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();

  if (!user) return null;

  const supabase = await createClient();

  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();

  return data;
});
