import type { TrackInput, WireAnalyticsEvent } from '@/features/analytics/analytics.type';
import { isBot, resolveAppEnv, resolveDevice } from '@/features/analytics/env';
import { enqueue } from '@/features/analytics/queue';
import { routePath } from '@/features/analytics/route-path';
import { getVisitId, isInternal } from '@/features/analytics/visit';

let appendListener: (() => void) | null = null;

/** 전송(sync.ts)이 새 기록을 알게 한다. 등록하기 전의 기록도 큐에는 쌓인다 */
export function setAppendListener(listener: (() => void) | null) {
  appendListener = listener;
}

/**
 * 기록을 남긴다. 브라우저에서만 부른다.
 *
 * 기다리지 않고, 실패해도 던지지 않는다 — 기록 때문에 화면이 멈추면 안 된다.
 * `path` 는 이미 다른 화면으로 옮겨 간 뒤에 떠난 화면을 기록할 때만 넘긴다.
 */
export function track({ kind, props }: TrackInput, path = routePath(window.location.pathname)) {
  try {
    if (isBot(navigator.userAgent)) return;

    const event: WireAnalyticsEvent = {
      id: crypto.randomUUID(),
      visit_id: getVisitId(),
      kind,
      path,
      props,
      client_at: new Date().toISOString(),
      app_env: resolveAppEnv(window.location.hostname),
      device: resolveDevice(),
      is_internal: isInternal(),
    };

    enqueue(event);
    appendListener?.();
  } catch (error) {
    console.warn('[analytics] 기록하지 못했습니다', error);
  }
}
