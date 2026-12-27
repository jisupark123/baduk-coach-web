import { QA_PASSWORD, type QaAccount } from '@/features/auth/qa-login';
import { getSupabase } from '@/shared/lib/supabase/client';

/** QA 계정으로 로그인한다. 계정이 없으면 가입부터 한다. 실패하면 이유를, 성공하면 null 을 돌려준다 */
export async function signInAsQa(account: QaAccount): Promise<string | null> {
  const { auth } = getSupabase();
  const credentials = { email: account.email, password: QA_PASSWORD };
  const signIn = await auth.signInWithPassword(credentials);

  if (signIn.error?.code === 'invalid_credentials') {
    // 처음 쓰는 이름 — 가입 메타데이터 name 을 handle_new_user 트리거가 닉네임으로 옮긴다
    const signUp = await auth.signUp({ ...credentials, options: { data: { name: account.nickname } } });

    if (signUp.error || !signUp.data.session) {
      return `QA 계정을 만들지 못했습니다: ${signUp.error?.message ?? '세션 없음'}`;
    }
  } else if (signIn.error) {
    return `QA 로그인에 실패했습니다: ${signIn.error.message}`;
  }

  return null;
}
