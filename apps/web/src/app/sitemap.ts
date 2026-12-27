import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/shared/utils/site';

// 정적 파일로 내보내려면 필요하다 (next.config.ts 의 output: 'export')
export const dynamic = 'force-static';

/** 검색에 내보내는 페이지. 고르는 기준은 docs/marketing/seo/README.md 의 표에 있다. 더할 때는 그 페이지에 canonical 도 넣는다 */
const INDEXED_PATHS = ['/', '/lesson-policy', '/privacy'];

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED_PATHS.map((path) => ({ url: new URL(path, SITE_URL).href }));
}
