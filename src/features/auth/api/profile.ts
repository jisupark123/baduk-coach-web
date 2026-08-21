import type { Tables } from '@/shared/lib/supabase/database.types';
import { createClient } from '@/shared/lib/supabase/server';

export type Profile = Tables<'profiles'>;

/** 로그인한 사용자의 프로필. 비로그인이면 null */
export async function getMyProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();

  return data;
}
