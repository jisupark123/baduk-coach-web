import { browserStore, tabStore } from '@/features/analytics/storage';

const VISIT_KEY = 'analytics.visit.v1';
const VISIT_STARTED_KEY = 'analytics.visitStarted.v1';
const INTERNAL_KEY = 'analytics.internal.v1';

/**
 * 방문 한 번을 잇는 임의의 값. 탭 하나가 방문 하나다.
 * 탭 저장소에 두어 구글 로그인을 다녀와도 이어지고, 탭을 닫으면 사라져 재방문은 잇지 못한다.
 */
export function getVisitId(): string {
  const stored = tabStore.get(VISIT_KEY);

  if (stored) return stored;

  const created = crypto.randomUUID();

  tabStore.set(VISIT_KEY, created);

  return created;
}

/** 이 방문에서 처음 부를 때만 true */
export function claimVisitStart(): boolean {
  if (tabStore.get(VISIT_STARTED_KEY)) return false;

  tabStore.set(VISIT_STARTED_KEY, '1');

  return true;
}

/** 관리자의 브라우저로 표시한다. 로그아웃해도 남는다. 홈을 살펴보는 관리자의 방문이 손님의 방문과 섞이지 않게 한다 */
export const markInternal = () => browserStore.set(INTERNAL_KEY, '1');

export const isInternal = () => browserStore.get(INTERNAL_KEY) === '1';

const tag = (params: URLSearchParams, name: string) => params.get(name)?.slice(0, 100) || null;

/** 어디서 들어왔는가 */
export function readTrafficSource(referrer: string, search: string) {
  const params = new URLSearchParams(search);

  return {
    referrer_host: URL.canParse(referrer) ? new URL(referrer).hostname.slice(0, 100) || null : null,
    utm_source: tag(params, 'utm_source'),
    utm_medium: tag(params, 'utm_medium'),
    utm_campaign: tag(params, 'utm_campaign'),
  };
}
