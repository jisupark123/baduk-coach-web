import { describe, expect, it } from 'vitest';

import { TokenBucket } from '@/rate-limit';

function takeMany(bucket: TokenBucket, count: number, now: number): number {
  let passed = 0;

  for (let i = 0; i < count; i++) if (bucket.take(now)) passed++;

  return passed;
}

describe('TokenBucket', () => {
  it('가득 찬 상태로 시작해 burst 만큼만 한 번에 통과시킨다', () => {
    const bucket = new TokenBucket(80, 80, 0);

    expect(takeMany(bucket, 200, 0)).toBe(80);
  });

  it('경과 시간에 비례해 보충한다', () => {
    const bucket = new TokenBucket(80, 80, 0);

    takeMany(bucket, 80, 0);
    expect(bucket.take(0)).toBe(false);
    // 80/s → 12.5ms 에 하나
    expect(takeMany(bucket, 10, 100)).toBe(8);
  });

  it('보충은 burst 를 넘지 않는다', () => {
    const bucket = new TokenBucket(80, 80, 0);

    expect(takeMany(bucket, 200, 60_000)).toBe(80);
  });

  it('초당 rate 를 꾸준히 넘게 보내면 초당 rate 건만 통과한다', () => {
    const bucket = new TokenBucket(80, 80, 0);
    let passed = 0;

    // 10초 동안 초당 200건(5ms 간격)
    for (let t = 0; t < 10_000; t += 5) if (bucket.take(t)) passed++;

    // 처음 버킷 80 + 10초 × 80
    expect(passed).toBeGreaterThanOrEqual(870);
    expect(passed).toBeLessThanOrEqual(880);
  });

  it('시계가 뒤로 가도 토큰을 늘리지 않는다', () => {
    const bucket = new TokenBucket(2, 1, 1000);

    takeMany(bucket, 2, 1000);
    expect(bucket.take(500)).toBe(false);
  });
});
