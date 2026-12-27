import { Suspense } from 'react';

import { ReportEditScreen } from '@/app/admin/reports/edit/_components/ReportEditScreen';

/** 리포트 편집 — `/admin/reports/edit?id=<리포트 ID>` (shared/utils/paths.ts) */
export default function ReportEditPage() {
  return (
    <Suspense>
      <ReportEditScreen />
    </Suspense>
  );
}
