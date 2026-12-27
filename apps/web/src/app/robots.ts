import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/shared/utils/site';

// 정적 파일로 내보내려면 필요하다 (next.config.ts 의 output: 'export')
export const dynamic = 'force-static';

/** 검색에서 뺄 페이지를 여기서 막지 않는다. 막으면 검색 로봇이 그 페이지의 noindex 를 읽지 못한다 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
