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
