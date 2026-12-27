import { isAuthPath } from '@/features/analytics/route-path';
import { tabStore } from '@/features/analytics/storage';
import { track } from '@/features/analytics/track';

const PENDING_KEY = 'analytics.loginPending.v1';

/** 로그인 버튼을 눌렀다. 구글에 다녀오면 문서가 바뀌므로 다녀왔다는 표시를 남긴다 */
export function trackLoginAttempt() {
  track({ kind: 'login_attempted', props: { provider: 'google' } });
  tabStore.set(PENDING_KEY, '1');
}

/** 구글로 가지도 못했다 */
export function trackLoginStartFailure() {
  tabStore.remove(PENDING_KEY);
  track({ kind: 'login_result', props: { result: 'failed' } });
}

/** 문서를 새로 열 때 부른다. 구글에 다녀온 참이면 결과를 남긴다 */
export async function trackLoginReturn() {
  // 구글에서 돌아온 주소는 거쳐 가는 곳이라, 표시를 남겨 두고 다음 문서에서 결과를 본다
  if (isAuthPath(window.location.pathname) || !tabStore.get(PENDING_KEY)) return;

  tabStore.remove(PENDING_KEY);

  // 실패하면 /auth/callback 이 여기로 보낸다
  if (window.location.pathname === '/login' && new URLSearchParams(window.location.search).has('error')) {
    track({ kind: 'login_result', props: { result: 'failed' } });

    return;
  }

  // 로그인하고 온 문서에서만 필요하므로 그때 불러온다
  const { getSupabase } = await import('@/shared/lib/supabase/client');
  const { data } = await getSupabase().auth.getSession();

  // 세션이 없으면 구글에서 뒤로 돌아온 것이다. 결과가 없는 시도로 남긴다
  if (data.session && !data.session.user.is_anonymous) track({ kind: 'login_result', props: { result: 'success' } });
}
