import { SITE_NAME, SITE_URL } from '@/shared/utils/site';

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: SITE_NAME,
      alternateName: '다음한수',
      url: `${SITE_URL}/`,
      inLanguage: 'ko',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/logo-profile.png`,
    },
  ],
};

/** 검색 엔진에 사이트 이름과 로고를 알리는 구조화 데이터. 홈에만 둔다 (docs/marketing/seo/search-engine-rules.md) */
export function SiteJsonLd() {
  // 자식으로 넣으면 React 가 따옴표를 이스케이프해 JSON 이 깨진다. 값은 모두 위의 상수라 외부 입력이 섞이지 않는다
  // eslint-disable-next-line react/no-danger
  return <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />;
}
