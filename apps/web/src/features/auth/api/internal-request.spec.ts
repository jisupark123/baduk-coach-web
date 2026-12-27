import { beforeEach, describe, expect, it, vi } from 'vitest';

import { isInternalRequest } from '@/features/auth/api/internal-request';

const { headers, hasRole } = vi.hoisted(() => ({ headers: vi.fn(), hasRole: vi.fn() }));

vi.mock('next/headers', () => ({ headers }));
vi.mock('@/features/auth/api/roles', () => ({ hasRole }));

const from = (host: string) => headers.mockResolvedValue(new Headers({ host }));

beforeEach(() => {
  hasRole.mockResolvedValue(false);
});

describe('isInternalRequest', () => {
  it.each(['www.hansu.app', 'baduk-coach-web.vercel.app'])('운영(%s)에 온 손님은 아니다', async (host) => {
    from(host);
    expect(await isInternalRequest()).toBe(false);
  });

  it.each(['localhost:3100', 'baduk-git-x.vercel.app'])('운영이 아닌 주소(%s)는 그렇다', async (host) => {
    from(host);
    expect(await isInternalRequest()).toBe(true);
  });

  it('운영이라도 관리자는 그렇다', async () => {
    from('hansu.app');
    hasRole.mockResolvedValue(true);
    expect(await isInternalRequest()).toBe(true);
  });

  it('관리자인지 확인하지 못하면 손님으로 본다', async () => {
    from('hansu.app');
    hasRole.mockRejectedValue(new Error('timeout'));
    expect(await isInternalRequest()).toBe(false);
  });
});
