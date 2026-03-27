/**
 * 함수 호출 빈도를 제한하는 쓰로틀 유틸리티.
 *
 * 마지막 호출 이후 `limit`ms가 경과하면 즉시 실행하고,
 * 그렇지 않으면 남은 시간 후 실행되도록 타이머를 예약한다.
 * 연속 호출 시 이전 타이머는 유지되며 중복 예약을 방지한다.
 *
 * @param fn - 쓰로틀을 적용할 원본 함수
 * @param limit - 호출 간 최소 간격 (밀리초)
 * @returns 쓰로틀이 적용된 래퍼 함수
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface ThrottledFunction<T extends (...args: any[]) => void> {
  (...args: Parameters<T>): void;
  cancel: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function throttle<T extends (...args: any[]) => void>(fn: T, limit: number): ThrottledFunction<T> {
  let lastCall = 0;
  let timeout: number | null = null;

  const throttled = (...args: Parameters<T>) => {
    const now = performance.now();
    const remaining = limit - (now - lastCall);

    if (remaining <= 0) {
      if (timeout) {
        clearTimeout(timeout);
        timeout = null;
      }
      lastCall = now;
      fn(...args);
    } else if (!timeout) {
      timeout = window.setTimeout(() => {
        lastCall = performance.now();
        timeout = null;
        fn(...args);
      }, remaining);
    }
  };

  throttled.cancel = () => {
    if (timeout) {
      clearTimeout(timeout);
      timeout = null;
    }
    lastCall = 0;
  };

  return throttled;
}
