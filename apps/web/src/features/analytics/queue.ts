import type { WireAnalyticsEvent } from '@/features/analytics/analytics.type';
import { tabStore } from '@/features/analytics/storage';

const QUEUE_KEY = 'analytics.queue.v1';

/** 오래 전송하지 못해도 저장소를 잠식하지 않게, 넘으면 오래된 것부터 버린다 */
export const MAX_QUEUE = 300;

/** 아직 도착을 확인하지 못한 기록. 탭 저장소에 두어 다른 문서로 옮겨 가도 남는다 */
export function readQueue(): WireAnalyticsEvent[] {
  try {
    const parsed: unknown = JSON.parse(tabStore.get(QUEUE_KEY) ?? '[]');

    return Array.isArray(parsed) ? (parsed as WireAnalyticsEvent[]) : [];
  } catch {
    return [];
  }
}

export function enqueue(event: WireAnalyticsEvent) {
  tabStore.set(QUEUE_KEY, JSON.stringify([...readQueue(), event].slice(-MAX_QUEUE)));
}

/** 도착한 기록을 뺀다. 보내는 동안 새로 쌓인 것이 있으므로 지금의 큐에서 id 로 뺀다 */
export function removeFromQueue(sent: readonly WireAnalyticsEvent[]) {
  const ids = new Set(sent.map(({ id }) => id));
  const rest = readQueue().filter(({ id }) => !ids.has(id));

  if (rest.length > 0) tabStore.set(QUEUE_KEY, JSON.stringify(rest));
  else tabStore.remove(QUEUE_KEY);
}
