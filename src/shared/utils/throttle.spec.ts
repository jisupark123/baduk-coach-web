import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { throttle } from '@/shared/utils/throttle';

describe('throttle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('첫 번째 호출은 트레일링으로 예약되어야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    throttled();
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('제한 시간 내 연속 호출은 하나의 트레일링만 예약해야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    throttled();
    throttled();
    throttled();

    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('트레일링 실행 후 limit 경과 시 즉시 실행해야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    // t=0: 트레일링 예약
    throttled();
    // t=100: 트레일링 실행, lastCall=100
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);

    // t=200: limit(100) 경과 → 즉시 실행
    vi.advanceTimersByTime(100);
    throttled();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('즉시 실행 후 제한 시간 내 호출은 트레일링으로 예약되어야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    // t=0: 트레일링 예약
    throttled();
    // t=100: 트레일링 실행, lastCall=100
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);

    // t=200: 즉시 실행, lastCall=200
    vi.advanceTimersByTime(100);
    throttled();
    expect(fn).toHaveBeenCalledTimes(2);

    // t=250: 제한 시간 내 → 트레일링 예약
    vi.advanceTimersByTime(50);
    throttled();
    expect(fn).toHaveBeenCalledTimes(2);

    // t=300: 트레일링 실행
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('트레일링 대기 중 추가 호출은 중복 예약하지 않아야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    // t=0: 트레일링 예약
    throttled();

    // t=30, 60: 이미 타이머 존재 → 무시
    vi.advanceTimersByTime(30);
    throttled();
    vi.advanceTimersByTime(30);
    throttled();

    // t=100: 트레일링 실행 (1회만)
    vi.advanceTimersByTime(40);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('즉시 실행 시 대기 중인 타이머를 취소해야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    // t=0: 트레일링 예약
    throttled();
    // t=100: 트레일링 실행, lastCall=100
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);

    // t=200: 즉시 실행, lastCall=200
    vi.advanceTimersByTime(100);
    throttled();
    expect(fn).toHaveBeenCalledTimes(2);

    // t=250: 트레일링 예약 (remaining=50)
    vi.advanceTimersByTime(50);
    throttled();

    // t=300: 트레일링 실행 되기 전에 limit까지 대기 후 즉시 실행으로 전환
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(3);

    // 추가 타이머 없음
    vi.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('인자를 원본 함수에 올바르게 전달해야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    throttled('a', 1);
    vi.advanceTimersByTime(100);

    expect(fn).toHaveBeenCalledWith('a', 1);
  });

  it('트레일링 실행 시 최초 예약된 인자를 전달해야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    // 첫 호출로 트레일링 예약
    throttled('first');

    // 이미 타이머 존재 → 무시됨
    vi.advanceTimersByTime(50);
    throttled('second');

    // 트레일링 실행: 최초 예약된 'first' 인자 사용
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('first');
  });

  it('여러 사이클에 걸쳐 올바른 횟수만큼 실행해야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    // 사이클 1: t=0 트레일링 예약 → t=100 실행
    throttled();
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);

    // 사이클 2: t=200 즉시 실행
    vi.advanceTimersByTime(100);
    throttled();
    expect(fn).toHaveBeenCalledTimes(2);

    // 사이클 3: t=250 트레일링 예약 → t=300 실행
    vi.advanceTimersByTime(50);
    throttled();
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(3);

    // 사이클 4: t=400 즉시 실행
    vi.advanceTimersByTime(100);
    throttled();
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it('cancel 호출 시 대기 중인 트레일링 예약이 취소되어야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    throttled(); // 트레일링 예약
    expect(fn).not.toHaveBeenCalled();

    throttled.cancel(); // 100ms 되기 전 취소

    vi.advanceTimersByTime(100);
    // cancel()로 타이머가 제거되었으므로 호출되지 않아야 함
    expect(fn).not.toHaveBeenCalled();
  });

  it('cancel 호출 이후에도 새로 호출하면 다시 정상 동작해야 한다.', () => {
    const fn = vi.fn();
    const throttled = throttle(fn, 100);

    throttled(); // 트레일링 예약
    throttled.cancel(); // 취소 (lastCall도 0으로 초기화됨)

    vi.advanceTimersByTime(50); // t = 50.

    // 100ms 이전이므로 immediate 실행 안되고 새로 트레일링으로 등록됨
    throttled();
    expect(fn).not.toHaveBeenCalled();

    // 나머지 50ms 대기 시 실행되어야 함
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(1);

    // 다시 한참 뒤에 부르면 즉시 실행
    vi.advanceTimersByTime(100);
    throttled();
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
