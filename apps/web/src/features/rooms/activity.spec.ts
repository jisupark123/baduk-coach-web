import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MEMBER_GRACE_MS, ROOM_IDLE_TTL_MS, ROOM_TOUCH_MS, startRoomTouch } from '@/features/rooms/activity';

// 테스트는 웹 프로젝트(apps/web)에서 돈다 — 마이그레이션은 서버 프로젝트(apps/server/supabase)가 소유한다
const MIGRATIONS_DIR = join(process.cwd(), '../server/supabase/migrations');

/** 가장 마지막에 private.<name>() 을 정의한 마이그레이션의 interval 값(ms) */
function serverIntervalMs(name: string): number {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  let ttl: number | null = null;

  for (const file of files) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    const match = sql.match(
      new RegExp(`function private\\.${name}\\(\\)[\\s\\S]*?interval '(\\d+) (second|minute|hour)s?'`),
    );

    if (!match) continue;

    const unit = { second: 1_000, minute: 60_000, hour: 3_600_000 }[match[2] as 'second' | 'minute' | 'hour'];

    ttl = Number(match[1]) * unit;
  }

  if (ttl === null) throw new Error(`private.${name}() 정의를 찾지 못했습니다.`);

  return ttl;
}

describe('방 활동 신호 상수', () => {
  it('클라이언트 유휴 판정 시간이 서버 private.room_idle_ttl() 과 같다', () => {
    expect(ROOM_IDLE_TTL_MS).toBe(serverIntervalMs('room_idle_ttl'));
  });

  it('클라이언트 멤버 유예 시간이 서버 private.member_grace() 와 같다', () => {
    expect(MEMBER_GRACE_MS).toBe(serverIntervalMs('member_grace'));
  });

  it('신호 간격이 멤버 유예 시간보다 충분히 짧다 — 신호를 여러 번 놓쳐도 방에서 내보내지지 않는다', () => {
    expect(ROOM_TOUCH_MS * 5).toBeLessThanOrEqual(MEMBER_GRACE_MS);
  });

  it('멤버 유예 시간이 유휴 판정 시간보다 짧다 — 떠난 참가자가 방이 지워지기 전에 정리된다', () => {
    expect(MEMBER_GRACE_MS).toBeLessThan(ROOM_IDLE_TTL_MS);
  });

  it('신호 간격이 유휴 판정 시간보다 충분히 짧다 — 신호를 여러 번 놓쳐도 방이 지워지지 않는다', () => {
    expect(ROOM_TOUCH_MS * 5).toBeLessThanOrEqual(ROOM_IDLE_TTL_MS);
  });
});

describe('startRoomTouch', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('시작하자마자 한 번 보내고 간격마다 다시 보낸다', () => {
    const touch = vi.fn(() => Promise.resolve());

    const stop = startRoomTouch({ touch, intervalMs: 1_000 });

    expect(touch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(999);
    expect(touch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1);
    expect(touch).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(3_000);
    expect(touch).toHaveBeenCalledTimes(5);

    stop();
  });

  it('기본 간격은 ROOM_TOUCH_MS 다', () => {
    const touch = vi.fn(() => Promise.resolve());

    const stop = startRoomTouch({ touch });

    vi.advanceTimersByTime(ROOM_TOUCH_MS);
    expect(touch).toHaveBeenCalledTimes(2);

    stop();
  });

  it('멈추면 더 보내지 않는다', () => {
    const touch = vi.fn(() => Promise.resolve());

    const stop = startRoomTouch({ touch, intervalMs: 1_000 });

    stop();
    vi.advanceTimersByTime(10_000);

    expect(touch).toHaveBeenCalledTimes(1);
  });

  it('신호가 실패해도(거부 · 동기 예외) 다음 주기에 다시 보낸다', async () => {
    const unhandled = vi.fn();

    process.on('unhandledRejection', unhandled);

    const touch = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('network'))
      .mockImplementationOnce(() => {
        throw new Error('sync');
      })
      .mockResolvedValue(undefined);

    const stop = startRoomTouch({ touch, intervalMs: 1_000 });

    vi.advanceTimersByTime(2_000);
    expect(touch).toHaveBeenCalledTimes(3);

    // 거부된 promise 가 처리되지 않은 채 남지 않는다
    await vi.advanceTimersByTimeAsync(0);
    await Promise.resolve();
    expect(unhandled).not.toHaveBeenCalled();

    stop();
    process.off('unhandledRejection', unhandled);
  });

  it('PromiseLike(then 만 있는 빌더)도 받는다 — supabase rpc 빌더는 then 이 불려야 실행된다', () => {
    const then = vi.fn((resolve?: (value: unknown) => unknown) => {
      resolve?.(undefined);

      return Promise.resolve();
    });

    const stop = startRoomTouch({ touch: () => ({ then }) as PromiseLike<unknown>, intervalMs: 1_000 });

    expect(then).toHaveBeenCalledTimes(1);

    stop();
  });
});
