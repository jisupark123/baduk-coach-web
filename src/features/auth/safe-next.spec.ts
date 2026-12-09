import { describe, expect, it } from 'vitest';

import { safeNextPath } from '@/features/auth/safe-next';

describe('safeNextPath', () => {
  it('내부 경로는 그대로 쓴다', () => {
    expect(safeNextPath('/rooms/abc?x=1')).toBe('/rooms/abc?x=1');
    expect(safeNextPath('/')).toBe('/');
  });

  it('없거나 외부로 나가는 경로는 홈으로 바꾼다', () => {
    expect(safeNextPath(null)).toBe('/');
    expect(safeNextPath(undefined)).toBe('/');
    expect(safeNextPath('')).toBe('/');
    expect(safeNextPath('//evil.example.com')).toBe('/');
    expect(safeNextPath('https://evil.example.com')).toBe('/');
    expect(safeNextPath('rooms/abc')).toBe('/');
  });
});
