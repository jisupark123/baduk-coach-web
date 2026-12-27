'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

import NotFound from '@/app/not-found';
import { ReportBook } from '@/app/reports/_components/ReportBook';
import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import { useMyAccount } from '@/features/auth/useMyAccount';
import { getReport } from '@/features/reports/api/queries';
import { reportInfoLine } from '@/features/reports/content';
import { Logo } from '@/shared/components/Logo';
import { Button } from '@/shared/components/ui/button';
import { throwWithoutData } from '@/shared/lib/query-client';
import { reportEditPath } from '@/shared/utils/paths';

/** 초안은 관리자에게만 보인다 (RLS) */
export function ReportScreen() {
  const id = useSearchParams().get('id') ?? '';
  const { data: report } = useQuery({
    queryKey: ['reports', 'one', id],
    queryFn: () => getReport(id),
    throwOnError: throwWithoutData,
  });
  const { data: account } = useMyAccount();
  const pageTitle = report?.title;

  useEffect(() => {
    if (pageTitle) document.title = `${pageTitle} | 다음 한 수`;
  }, [pageTitle]);

  if (report === undefined) return <div className='min-h-screen bg-stone-200' />;
  if (report === null) return <NotFound />;

  const { title, playerBlack, playerWhite, result, sgf, content, isPublished } = report;

  return (
    <div data-theme='light' className='min-h-screen bg-stone-200 font-sans-kr break-keep text-stone-900'>
      <TrackOnMount event={{ kind: 'report_opened', props: { report_id: id } }} />
      <header className='px-4 py-5 sm:px-6'>
        <div className='mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4'>
          <Link href='/'>
            <Logo className='text-2xl' />
          </Link>
          {account?.roles.includes('admin') && (
            <div className='flex items-center gap-3 text-sm text-stone-600'>
              {!isPublished && <span>관리자에게만 보이는 초안</span>}
              <Button asChild variant='outline' size='sm'>
                <Link href={reportEditPath(id)}>수정하기</Link>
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
