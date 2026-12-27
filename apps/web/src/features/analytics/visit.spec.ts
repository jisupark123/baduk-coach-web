import { beforeEach, describe, expect, it } from 'vitest';

import { claimVisitStart, getVisitId, readTrafficSource } from '@/features/analytics/visit';

beforeEach(() => sessionStorage.clear());

describe('방문', () => {
  it('같은 탭에서는 번호가 같고, 탭 저장소가 비면 새로 만든다', () => {
    const first = getVisitId();

    expect(getVisitId()).toBe(first);
    sessionStorage.clear();
    expect(getVisitId()).not.toBe(first);
  });

  it('시작은 한 번만 센다', () => {
    expect(claimVisitStart()).toBe(true);
    expect(claimVisitStart()).toBe(false);
  });
});

describe('readTrafficSource', () => {
  it('이전 주소에서 도메인만 남긴다', () => {
    const source = readTrafficSource('https://search.naver.com/search?query=secret', '?utm_source=cafe&utm_medium=');

    expect(source).toEqual({
      referrer_host: 'search.naver.com',
      utm_source: 'cafe',
      utm_medium: null,
      utm_campaign: null,
    });
  });

  it('직접 들어왔으면 비운다', () => {
    expect(readTrafficSource('', '').referrer_host).toBeNull();
  });
});
