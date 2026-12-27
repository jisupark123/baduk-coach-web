import type { WireAnalyticsEvent } from '@/features/analytics/analytics.type';
import { isInternal } from '@/features/analytics/visit';

/** DB 함수가 한 번에 받는 수와 맞춘다 (record_analytics_events) */
export const BATCH_SIZE = 50;
const TIMEOUT_MS = 10_000;

/** `retry` 는 큐에 두고 다시 보낸다. `drop` 은 다시 보내도 거절되므로 버린다 */
export type SendResult = 'sent' | 'retry' | 'drop';

/**
 * 기록 묶음을 보낸다.
 *
 * supabase-js 대신 fetch 를 쓴다 — 화면을 떠나는 중에도 요청이 끝까지 가려면 `keepalive` 가 있어야 하고,
 * 로그인한 사람의 토큰을 붙이지 않아야 누구의 기록인지 서버도 알 수 없다.
 */
export async function sendBatch(events: readonly WireAnalyticsEvent[]): Promise<SendResult> {
  // 기록한 뒤에 관리자로 밝혀졌을 수 있어 보낼 때 다시 본다
  const payload = isInternal() ? events.map((event) => ({ ...event, is_internal: true })) : events;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL!}/rest/v1/rpc/record_analytics_events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ p_events: payload }),
      keepalive: true,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (response.ok) return 'sent';
    if (response.status >= 500 || response.status === 408 || response.status === 429) return 'retry';

    console.warn(`[analytics] 기록이 거절돼 버립니다: HTTP ${response.status}`);

    return 'drop';
  } catch {
    // 오프라인이거나 요청이 막혔다
    return 'retry';
  }
}
