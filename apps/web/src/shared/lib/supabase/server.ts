import { cache } from 'react';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

import { withAuthTimeout } from '@/shared/lib/supabase/auth-timeout';
import { cookieOptions } from '@/shared/lib/supabase/cookie-options';
import type { Database } from '@/shared/lib/supabase/database.types';

/** 서버 컴포넌트 · Route Handler · Server Action 용 Supabase 클라이언트 */
export async function createClient() {
  const cookieStore = await cookies();

  return withAuthTimeout(
    createServerClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookieOptions,
        cookies: {
          getAll: () => cookieStore.getAll(),
          setAll: (list) => {
            try {
              list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
            } catch {
              // Server Component 에서의 호출 — 세션 갱신은 middleware가 담당한다
            }
          },
        },
      },
    ),
  );
}

/**
 * 지금 로그인한 사용자. 비로그인(또는 auth 응답 시간 초과)이면 null.
 *
 * `auth.getUser` 는 매번 Supabase Auth 로 네트워크 요청을 보낸다. 한 번의 서버 렌더에서
 * 페이지 · 조회 함수가 각자 부르면 같은 확인이 여러 번 나가므로 cache 로 요청 단위로 합친다.
 * 쓰기(서버 액션)는 요청마다 따로 확인해도 되므로 여기에 의존하지 않아도 된다.
 */
export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
});
