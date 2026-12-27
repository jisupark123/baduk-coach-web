import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ReportBook } from '@/app/reports/[id]/_components/ReportBook';
import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import { hasRole } from '@/features/auth/api/roles';
import { getReport } from '@/features/reports/api/queries';
import { reportInfoLine } from '@/features/reports/content';
import { Button } from '@/shared/components/ui/button';

type ReportPageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: ReportPageProps): Promise<Metadata> {
  const report = await getReport((await params).id);

  // 견본은 홈에서 들어오는 글이라 검색에는 내보내지 않는다 (docs/marketing/seo/README.md)
  return { title: `${report?.title ?? '기보 리포트'} | 다음 한 수`, robots: { index: false } };
}

/** 기보 리포트 샘플. 초안은 관리자에게만 보인다 (RLS) */
export default async function ReportPage({ params }: ReportPageProps) {
  const { id } = await params;
  const [report, canEdit] = await Promise.all([getReport(id), hasRole('admin')]);

  if (!report) notFound();

  const { title, playerBlack, playerWhite, result, sgf, content, isPublished } = report;

  return (
    <div data-theme='light' className='min-h-screen bg-stone-200 font-sans-kr break-keep text-stone-900'>
      <TrackOnMount event={{ kind: 'report_opened', props: { report_id: id } }} />
      <header className='px-4 py-5 sm:px-6'>
        <div className='mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4'>
          <Link href='/' className='font-serif-kr text-2xl font-bold'>
            다음 한 수
          </Link>
          {canEdit && (
            <div className='flex items-center gap-3 text-sm text-stone-600'>
              {!isPublished && <span>관리자에게만 보이는 초안</span>}
              <Button asChild variant='outline' size='sm'>
                <Link href={`/admin/reports/${id}`}>수정하기</Link>
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className='px-3 pb-6 sm:px-6 xl:px-1'>
        <ReportBook
          reportId={id}
          title={title}
          info={reportInfoLine({ playerBlack, playerWhite, result })}
          sgf={sgf}
          content={content}
        />
      </main>
    </div>
  );
}
