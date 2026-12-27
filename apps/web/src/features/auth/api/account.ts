import { getSupabase } from '@/shared/lib/supabase/client';
import type { Enums, Tables } from '@/shared/lib/supabase/database.types';
import { getCurrentUser } from '@/shared/lib/supabase/user';

export type Profile = Tables<'profiles'>;

/** 회원의 역할. `user` 는 로그인한 모두가 가지므로 DB 에 두지 않고, 나머지는 `user_roles` 에 있다 */
export type UserRole = 'user' | Enums<'app_role'>;

export type Account = {
  profile: Profile;
  /** 화면을 보여 줄지 정할 때 쓴다. 데이터 권한은 DB 의 `private.has_role` 이 따로 막는다 */
  roles: UserRole[];
};

/** 로그인한 사람의 프로필과 모든 역할. 비로그인이면 null */
export async function getMyAccount(): Promise<Account | null> {
  const user = await getCurrentUser();

  if (!user) return null;

  const supabase = getSupabase();
  const [{ data: profile, error: profileError }, { data: roles, error: rolesError }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', user.id),
  ]);

  if (profileError) throw new Error(`프로필을 읽지 못했습니다: ${profileError.message}`);
  if (rolesError) throw new Error(`역할을 읽지 못했습니다: ${rolesError.message}`);
  if (!profile) return null;

  return { profile, roles: ['user', ...roles.map(({ role }) => role)] };
}
