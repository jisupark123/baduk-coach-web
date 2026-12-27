import { describe, expect, it } from 'vitest';

import { isInAppBrowser } from '@/features/auth/in-app-browser';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

describe('isInAppBrowser', () => {
  it.each([`${IPHONE} Mobile/15E148 KAKAOTALK 11.0.0`, `${IPHONE} NAVER(inapp; search; 1000; 12.0.0)`])(
    '앱 안의 브라우저를 알아본다: %s',
    (userAgent) => {
      expect(isInAppBrowser(userAgent)).toBe(true);
    },
  );

  it('일반 브라우저는 아니다', () => {
    expect(isInAppBrowser(`${IPHONE} Version/18.0 Mobile/15E148 Safari/604.1`)).toBe(false);
    expect(isInAppBrowser('Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0.0.0 Safari/537.36')).toBe(false);
  });
});
