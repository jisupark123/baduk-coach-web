import { describe, expect, it } from 'vitest';

import { safeNextPath } from '@/features/auth/safe-next';

describe('safeNextPath', () => {
  it('내부 경로는 그대로 쓴다', () => {
    expect(safeNextPath('/rooms?id=abc')).toBe('/rooms?id=abc');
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

  it.each([
    '/\\evil.example.com',
    '/\t/evil.example.com',
    '/\n/evil.example.com',
    '/.//evil.example.com',
    '/x/..//evil.example.com',
  ])('브라우저가 외부 주소로 읽는 모양도 홈으로 바꾼다 (%j)', (next) => {
    expect(new URL(safeNextPath(next), 'https://hansu.app').href).toBe('https://hansu.app/');
  });
});
