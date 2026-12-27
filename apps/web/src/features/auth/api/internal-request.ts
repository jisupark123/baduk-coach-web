import { headers } from 'next/headers';

import { resolveAppEnv } from '@/features/analytics/env';
import { hasRole } from '@/features/auth/api/roles';

/**
 * 손님이 아니라 우리가 한 요청인가. 운영이 아닌 주소에서 왔거나 관리자로 로그인했으면 그렇다.
 * 확인하지 못하면 손님으로 본다 — 관리자의 알림이 섞이는 것보다 손님의 신청을 놓치는 것이 나쁘다.
 */
export async function isInternalRequest(): Promise<boolean> {
  try {
    const host = (await headers()).get('host');
    const url = `http://${host}`;

    if (host && URL.canParse(url) && resolveAppEnv(new URL(url).hostname) !== 'production') return true;

    return await hasRole('admin');
  } catch {
    return false;
  }
}
