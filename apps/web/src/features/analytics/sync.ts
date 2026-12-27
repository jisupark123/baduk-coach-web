import { BATCH_SIZE, sendBatch } from '@/features/analytics/analytics.api';
import { readQueue, removeFromQueue } from '@/features/analytics/queue';
import { setAppendListener } from '@/features/analytics/track';

/** 이만큼 모았다가 한 번에 보낸다 */
export const FLUSH_DELAY_MS = 5000;

/**
 * 큐를 비우는 전송을 시작하고, 멈추는 함수를 돌려준다.
 *
 * 도착을 확인한 뒤에만 큐에서 뺀다. 화면을 떠나며 보낸 묶음은 응답을 받지 못해 다음 문서에서 한 번 더 나가지만,
 * DB 가 id 로 걸러 한 번만 남는다.
 */
export function startAnalyticsSync() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isFlushing = false;

  const flush = async () => {
    clearTimeout(timer);
    timer = undefined;
    if (isFlushing) return;

    isFlushing = true;
    try {
      for (let batch = readQueue().slice(0, BATCH_SIZE); batch.length > 0; batch = readQueue().slice(0, BATCH_SIZE)) {
        // 보내지 못했으면 다음 기회(새 기록 · 탭 복귀 · 네트워크 복구)까지 둔다
        if ((await sendBatch(batch)) === 'retry') return;

        removeFromQueue(batch);
      }
    } finally {
      isFlushing = false;
    }
  };

  /** 화면이 사라지는 중이라 응답을 기다릴 수 없다. 보내는 중인 묶음이 있어도 가장 최근 것을 바로 내보낸다 */
  const flushNow = () => {
    const batch = readQueue().slice(-BATCH_SIZE);

    if (batch.length > 0) {
      void sendBatch(batch).then((result) => {
        if (result !== 'retry') removeFromQueue(batch);
      });
    }
  };

  const schedule = () => {
    if (document.visibilityState === 'hidden') flushNow();
    else timer ??= setTimeout(() => void flush(), FLUSH_DELAY_MS);
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'hidden') flushNow();
    else void flush();
  };
  const handleOnline = () => void flush();

  setAppendListener(schedule);
  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('pagehide', flushNow);
  window.addEventListener('online', handleOnline);
  // 이전 문서가 남긴 것과 전송을 시작하기 전에 쌓인 것
  if (readQueue().length > 0) schedule();

  return () => {
    clearTimeout(timer);
    setAppendListener(null);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('pagehide', flushNow);
    window.removeEventListener('online', handleOnline);
  };
}
