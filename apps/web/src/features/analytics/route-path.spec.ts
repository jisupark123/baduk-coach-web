import { describe, expect, it } from 'vitest';

import { routePath } from '@/features/analytics/route-path';

describe('routePath', () => {
  it.each([
    ['/', '/'],
    ['/privacy/', '/privacy'],
    ['/rooms/3f0c', '/rooms/[id]'],
    ['/reports/3f0c', '/reports/[id]'],
    ['/invite/secret', '/invite/[token]'],
    ['/admin/reports/3f0c', '/admin'],
  ])('%s → %s', (pathname, expected) => {
    expect(routePath(pathname)).toBe(expected);
  });

  it.each(['/invite/secret/more', '/rooms/3f0c/more', '/administrator', '/unknown/secret'])(
    '모르는 주소는 내용을 남기지 않는다: %s',
    (pathname) => {
      expect(routePath(pathname)).toBe('other');
    },
  );
});
