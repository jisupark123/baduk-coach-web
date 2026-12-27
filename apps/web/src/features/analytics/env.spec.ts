import { describe, expect, it } from 'vitest';

import { isBot, resolveAppEnv } from '@/features/analytics/env';

describe('resolveAppEnv', () => {
  it.each([
    ['hansu.app', 'production'],
    ['www.hansu.app', 'production'],
    ['localhost', 'development'],
    ['next-hansu-git-main.vercel.app', 'preview'],
    ['hansu.app.example.com', 'preview'],
  ])('%s → %s', (hostname, expected) => {
    expect(resolveAppEnv(hostname)).toBe(expected);
  });
});

describe('isBot', () => {
  it('검색 로봇만 거른다', () => {
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(isBot('Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)')).toBe(true);
    expect(isBot('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0 Safari/537.36')).toBe(
      false,
    );
  });
});
