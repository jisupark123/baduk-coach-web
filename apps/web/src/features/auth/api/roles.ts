import { cache } from 'react';

import type { Enums } from '@/shared/lib/supabase/database.types';
import { createClient, getCurrentUser } from '@/shared/lib/supabase/server';

/** 회원의 역할. `user` 는 로그인한 모두가 가지므로 DB 에 두지 않고, 나머지는 `user_roles` 에 있다 */
export type UserRole = 'user' | Enums<'app_role'>;

/** 로그인한 사람의 모든 역할. 비로그인이면 빈 배열. 한 요청 안의 중복 호출은 cache로 합친다 */
export const getMyRoles = cache(async (): Promise<UserRole[]> => {
  const user = await getCurrentUser();

  if (!user) return [];

  const supabase = await createClient();
  const { data } = await supabase.from('user_roles').select('role').eq('user_id', user.id);

  return ['user', ...(data ?? []).map(({ role }) => role)];
});

/** 화면을 보여 줄지 정할 때 쓴다. 데이터 권한은 DB 의 `private.has_role` 이 따로 막는다 */
export async function hasRole(role: UserRole): Promise<boolean> {
  return (await getMyRoles()).includes(role);
}
