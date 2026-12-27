import { track } from '@/features/analytics/track';

/** 탭이 앞에 보이던 시간만 잰다. 기기 시계가 바뀌어도 어긋나지 않게 단조 시계를 쓴다 */
function startVisibleClock() {
  let total = 0;
  let since = document.visibilityState === 'visible' ? performance.now() : null;

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      since ??= performance.now();
    } else if (since !== null) {
      total += performance.now() - since;
      since = null;
    }
  };

  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    document.removeEventListener('visibilitychange', handleVisibility);

    return Math.round(total + (since === null ? 0 : performance.now() - since));
  };
}

/** 화면을 연 것을 남기고, 떠날 때 부를 함수를 돌려준다. 탭을 닫거나 다른 사이트로 가는 것은 스스로 안다 */
export function startPageView(path: string) {
  let stopClock: (() => number) | null = null;

  const open = () => {
    stopClock = startVisibleClock();
    track({ kind: 'page_viewed', props: {} }, path);
  };
  const leave = () => {
    if (!stopClock) return;

    track({ kind: 'page_left', props: { visible_ms: stopClock() } }, path);
    stopClock = null;
  };
  // 뒤로 가기로 되살아난 화면은 다시 그려지지 않으므로 직접 다시 센다
  const handlePageShow = (event: PageTransitionEvent) => {
    if (event.persisted && !stopClock) open();
  };

  open();
  // 큐를 비우는 전송(sync.ts)도 pagehide 를 듣는다. capture 로 먼저 받아야 떠난 기록이 그 전송에 실린다
  window.addEventListener('pagehide', leave, { capture: true });
  window.addEventListener('pageshow', handlePageShow);

  return () => {
    window.removeEventListener('pagehide', leave, { capture: true });
    window.removeEventListener('pageshow', handlePageShow);
    leave();
  };
}
