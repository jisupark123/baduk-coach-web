import { notFound } from 'next/navigation';

import { ReportEditor } from '@/app/admin/reports/[id]/_components/ReportEditor';
import { hasRole } from '@/features/auth/api/roles';
import { getReport } from '@/features/reports/api/queries';

type ReportEditPageProps = { params: Promise<{ id: string }> };

export default async function ReportEditPage({ params }: ReportEditPageProps) {
  // 공개한 리포트는 누구나 읽을 수 있으므로 관리자인지 따로 확인한다
  const [report, canEdit] = await Promise.all([getReport((await params).id), hasRole('admin')]);

  if (!report || !canEdit) notFound();

  return <ReportEditor key={report.id} report={report} />;
}
