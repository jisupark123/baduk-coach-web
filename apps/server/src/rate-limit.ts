/**
 * 토큰 버킷 레이트 리미터(순수 로직). 시간은 호출자가 넘긴다(ms, 단조 증가 시계 권장 — performance.now()).
 *
 * 버킷은 가득 찬 상태로 시작하고, 초당 ratePerSecond 개씩 burst 까지 보충된다. take() 가 false 면 그 건을 버린다.
 * 연결마다 하나씩 두므로 타이머 없이 호출 시점에 경과 시간만큼 보충한다.
 */
export class TokenBucket {
  private tokens: number;
  private last: number;
  private readonly burst: number;
  private readonly perMs: number;

  constructor(burst: number, ratePerSecond: number, now: number) {
    this.burst = burst;
    this.tokens = burst;
    this.last = now;
    this.perMs = ratePerSecond / 1000;
  }

  /** 토큰 하나를 쓴다. 남은 토큰이 없으면 false(버린다). */
  take(now: number): boolean {
    const elapsed = now - this.last;

    if (elapsed > 0) {
      this.tokens = Math.min(this.burst, this.tokens + elapsed * this.perMs);
      this.last = now;
    }

    if (this.tokens < 1) return false;

    this.tokens -= 1;

    return true;
  }
}
