import { getSupabase } from '@/shared/lib/supabase/client';

/** 로그아웃하고 홈으로 간다. 읽어 둔 내 정보가 남지 않게 문서를 새로 연다 */
export async function signOut() {
  await getSupabase().auth.signOut();

  window.location.assign('/');
}
