import { AuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';

/** 서버 측 세션 확인(getUser·getSession)에 허용하는 최대 시간 */
export const AUTH_TIMEOUT_MS = 5000;

function raceTimeout<R>(promise: Promise<R>, timeoutMs: number, onTimeout: (error: AuthRetryableFetchError) => R) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<R>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`[supabase] auth 응답이 ${timeoutMs}ms를 넘겨 비로그인으로 처리합니다.`);
      resolve(onTimeout(new AuthRetryableFetchError(`Auth request timed out after ${timeoutMs}ms`, 0)));
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * 서버용 Supabase 클라이언트의 `auth.getUser` / `auth.getSession`에 시간 상한을 둔다.
 *
 * 만료된 세션으로 토큰 갱신이 필요할 때 Supabase에 닿지 못하면(DNS 실패 등) auth-js는 이를
 * 재시도 가능한 에러로 보고 지수 백오프로 최대 약 30초간 재시도한다. 한 요청에서 여러 번
 * 호출하면 응답이 수십 초씩 지연되므로, 상한을 넘기면 비로그인(user·session = null)으로 응답한다.
 *
 * fetch를 4xx 등으로 바꿔 재시도를 끊지 않는 이유: auth-js가 세션을 무효로 판단해 쿠키를
 * 삭제하므로 일시적 장애에도 로그아웃된다. 시간 초과 시 백그라운드 재시도는 그대로 두고
 * 결과만 버린다.
 */
export function withAuthTimeout<T extends { auth: Pick<SupabaseClient['auth'], 'getUser' | 'getSession'> }>(
  client: T,
  timeoutMs = AUTH_TIMEOUT_MS,
): T {
  const { auth } = client;
  const getUser = auth.getUser.bind(auth);
  const getSession = auth.getSession.bind(auth);

  auth.getUser = (...args) => raceTimeout(getUser(...args), timeoutMs, (error) => ({ data: { user: null }, error }));

  auth.getSession = () => raceTimeout(getSession(), timeoutMs, (error) => ({ data: { session: null }, error }));

  return client;
}
