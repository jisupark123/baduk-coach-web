import { useQuery, type UseQueryOptions } from '@tanstack/react-query';

import type { Account } from '@/features/auth/api/account';
import { hasSessionCookie } from '@/shared/lib/supabase/cookie-options';

/** 로그인한 사람의 프로필과 역할. 읽는 동안은 `undefined`, 비로그인이면 `null` 이다 */
export function useMyAccount(options?: Pick<UseQueryOptions<Account | null>, 'throwOnError'>) {
  return useQuery<Account | null>({
    ...options,
    queryKey: ['account'],
    queryFn: async () => {
      if (!hasSessionCookie()) return null;

      const { getMyAccount } = await import('@/features/auth/api/account');

      return getMyAccount();
    },
  });
}
