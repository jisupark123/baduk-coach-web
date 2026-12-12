import { createBrowserClient } from '@supabase/ssr';

import { cookieOptions } from '@/shared/lib/supabase/cookie-options';
import type { Database } from '@/shared/lib/supabase/database.types';

let client: ReturnType<typeof createBrowserClient<Database>> | null = null;

/**
 * 브라우저용 Supabase 클라이언트.
 * 반드시 싱글턴으로 유지한다 — 컴포넌트마다 생성하면 WebSocket 연결이 중복된다.
 */
export function getSupabase() {
  client ??= createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions,
      realtime: { params: { eventsPerSecond: 60 } }, // 커서 전송(최대 30Hz, `CURSOR_QUALITY`)보다 여유를 둔 상한
    },
  );

  return client;
}
