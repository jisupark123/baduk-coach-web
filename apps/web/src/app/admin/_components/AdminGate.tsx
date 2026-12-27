'use client';

import { type ReactNode, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';

import NotFound from '@/app/not-found';
import { useMyAccount } from '@/features/auth/useMyAccount';
import { throwWithoutData } from '@/shared/lib/query-client';
import { loginPath } from '@/shared/utils/paths';

/**
 * 관리자만 들어온다. 다른 사람에게는 화면이 있다는 것도 알리지 않는다.
 * 안내를 가르는 일만 한다. 정적 파일은 누구나 받을 수 있으므로 데이터는 DB(RLS · RPC)가 막는다.
 */
export function AdminGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { data: account } = useMyAccount({ throwOnError: throwWithoutData });
  const isSignedOut = account === null;

  useEffect(() => {
    if (isSignedOut) router.replace(loginPath(`${pathname}${window.location.search}`));
  }, [isSignedOut, router, pathname]);

  if (!account) return null;

  return account.roles.includes('admin') ? children : <NotFound />;
}
