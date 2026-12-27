import { Suspense } from 'react';
import type { Metadata } from 'next';

import { ReportScreen } from '@/app/reports/_components/ReportScreen';

// 견본은 홈에서 들어오는 글이라 검색에는 내보내지 않는다 (docs/marketing/seo/README.md)
export const metadata: Metadata = { title: '기보 리포트 | 다음 한 수', robots: { index: false } };

/** 기보 리포트 샘플 — `/reports?id=<리포트 ID>` (shared/utils/paths.ts) */
export default function ReportPage() {
  return (
    <Suspense fallback={<div className='min-h-screen bg-stone-200' />}>
      <ReportScreen />
    </Suspense>
  );
}
