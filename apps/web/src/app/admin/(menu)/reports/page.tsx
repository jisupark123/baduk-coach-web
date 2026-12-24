import { notFound } from 'next/navigation';

import { NewReportButton } from '@/app/admin/reports/_components/NewReportButton';
import { ReportRow } from '@/app/admin/reports/_components/ReportRow';
import { hasRole } from '@/features/auth/api/roles';
import { getAllReports } from '@/features/reports/api/queries';

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeZone: 'Asia/Seoul' }).format(new Date(value));

export default async function ReportManagePage() {
  // layout 과 page 는 함께 렌더되므로 여기서도 확인한다
  if (!(await hasRole('admin'))) notFound();

  const reports = await getAllReports();

  return (
    <>
      <div className='flex flex-wrap items-end justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-bold'>기보 리포트 견본</h1>
          <p className='mt-1 text-stone-600'>공개한 견본은 홈의 기보 리포트 소개에 보여요.</p>
        </div>
        <NewReportButton />
      </div>

      {reports.length === 0 ? (
        <p className='rounded-xl border border-dashed border-stone-300 p-10 text-center text-stone-600'>
          아직 견본이 없어요. 기보 파일(SGF)을 올려 시작하세요.
        </p>
      ) : (
        <ul className='flex flex-col gap-3'>
          {reports.map((report) => (
            <ReportRow key={report.id} report={report} updatedLabel={formatDate(report.updatedAt)} />
          ))}
        </ul>
      )}
    </>
  );
}
