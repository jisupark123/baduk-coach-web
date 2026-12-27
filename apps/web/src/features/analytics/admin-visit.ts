import { isInternal, markInternal } from '@/features/analytics/visit';
import { hasSessionCookie } from '@/shared/lib/supabase/cookie-options';

/**
 * 관리자로 로그인한 브라우저면 표시한다. 문서를 새로 열 때 부른다. 로그인하면 문서가 바뀌므로 그때도 불린다.
 * 로그인하지 않은 손님은 쿠키가 없어 아무것도 불러오지 않는다. 기록에는 관리자인지만 남고 누구인지는 남지 않는다.
 */
export async function markAdminVisit() {
  if (isInternal() || !hasSessionCookie()) return;

  const { getSupabase } = await import('@/shared/lib/supabase/client');
  const supabase = getSupabase();
  const { data } = await supabase.auth.getSession();

  if (!data.session || data.session.user.is_anonymous) return;

  const { data: role } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', data.session.user.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (role) markInternal();
}
