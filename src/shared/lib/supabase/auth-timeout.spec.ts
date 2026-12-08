import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import { withAuthTimeout } from '@/shared/lib/supabase/auth-timeout';

const user = { id: 'user-1' };
const session = { access_token: 'token' };

function createFakeClient(delayMs: number) {
  const later = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), delayMs));

  return {
    auth: {
      getUser: vi.fn(() => later({ data: { user }, error: null })),
      getSession: vi.fn(() => later({ data: { session }, error: null })),
    },
  } as unknown as SupabaseClient;
}

describe('withAuthTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('제한 시간 안에 끝나면 원래 결과를 그대로 반환해야 한다.', async () => {
    const client = withAuthTimeout(createFakeClient(100), 1000);

    const userResult = client.auth.getUser();
    const sessionResult = client.auth.getSession();

    await vi.advanceTimersByTimeAsync(100);

    expect(await userResult).toEqual({ data: { user }, error: null });
    expect(await sessionResult).toEqual({ data: { session }, error: null });
  });

  it('getUser가 제한 시간을 넘기면 user를 null로, 재시도 가능 에러와 함께 반환해야 한다.', async () => {
    const client = withAuthTimeout(createFakeClient(30_000), 1000);

    const result = client.auth.getUser();

    await vi.advanceTimersByTimeAsync(1000);
    const { data, error } = await result;

    expect(data.user).toBeNull();
    expect(isAuthRetryableFetchError(error)).toBe(true);
  });

  it('getSession이 제한 시간을 넘기면 session을 null로 반환해야 한다.', async () => {
    const client = withAuthTimeout(createFakeClient(30_000), 1000);

    const result = client.auth.getSession();

    await vi.advanceTimersByTimeAsync(1000);
    const { data, error } = await result;

    expect(data.session).toBeNull();
    expect(isAuthRetryableFetchError(error)).toBe(true);
  });

  it('getUser에 전달한 인자를 원래 메서드로 넘겨야 한다.', async () => {
    const fake = createFakeClient(0);
    const original = fake.auth.getUser;
    const client = withAuthTimeout(fake, 1000);

    const result = client.auth.getUser('jwt');

    await vi.advanceTimersByTimeAsync(0);
    await result;

    expect(original).toHaveBeenCalledWith('jwt');
  });
});
