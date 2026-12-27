import { describe, expect, it } from 'vitest';

import { routePath } from '@/features/analytics/route-path';

describe('routePath', () => {
  it.each([
    ['/', '/'],
    ['/privacy/', '/privacy'],
    ['/rooms', '/rooms/[id]'],
    ['/reports/', '/reports/[id]'],
    ['/invite', '/invite/[token]'],
    ['/admin/reports/edit', '/admin'],
  ])('%s → %s', (pathname, expected) => {
    expect(routePath(pathname)).toBe(expected);
  });

  it.each(['/invite/secret', '/rooms/3f0c', '/administrator', '/unknown/secret'])(
    '모르는 주소는 내용을 남기지 않는다: %s',
    (pathname) => {
      expect(routePath(pathname)).toBe('other');
    },
  );
});
