import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ReportScenes } from '@/app/reports/[id]/_components/ReportScenes';
import { hasRole } from '@/features/auth/api/roles';
import { getReport } from '@/features/reports/api/queries';
import { Button } from '@/shared/components/ui/button';

type ReportPageProps = { params: Promise<{ id: string }> };

const HEADING = 'font-serif-kr text-3xl leading-snug font-bold';

export async function generateMetadata({ params }: ReportPageProps): Promise<Metadata> {
  const report = await getReport((await params).id);

  // 견본은 홈에서 들어오는 글이라 검색에는 내보내지 않는다 (docs/marketing/seo/README.md)
  return { title: `${report?.title ?? '기보 리포트'} | 다음 한 수`, robots: { index: false } };
}

/** 기보 리포트 견본. 초안은 관리자에게만 보인다 (RLS) */
export default async function ReportPage({ params }: ReportPageProps) {
  const { id } = await params;
  const [report, canEdit] = await Promise.all([getReport(id), hasRole('admin')]);

  if (!report) notFound();

  const { title, playerBlack, playerWhite, result, sgf, content, isPublished } = report;
  const info = [playerBlack && `흑 ${playerBlack}`, playerWhite && `백 ${playerWhite}`, result].filter(Boolean);

  return (
    <div data-theme='light' className='min-h-screen bg-stone-50 font-sans-kr break-keep text-stone-900'>
      <header className='px-6 py-5'>
        <div className='mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4'>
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

      <main className='px-6 py-12'>
        <div className='mx-auto flex max-w-5xl flex-col gap-20'>
          <div>
            <p className='font-bold text-emerald-800'>기보 리포트 견본</p>
            <h1 className='mt-2 font-serif-kr text-3xl leading-snug font-bold sm:text-4xl'>{title}</h1>
            {info.length > 0 && <p className='mt-4 text-lg text-stone-600'>{info.join(' · ')}</p>}
          </div>

          <section className='flex flex-col gap-10'>
            <h2 className={HEADING}>중요한 장면</h2>
            <ReportScenes sgf={sgf} scenes={content.scenes} />
          </section>

          <section>
            <h2 className={HEADING}>총평</h2>
            <p className='mt-5 max-w-3xl text-lg leading-8 whitespace-pre-line text-stone-700'>{content.summary}</p>
          </section>

          <section>
            <h2 className={HEADING}>이렇게 공부해 보세요</h2>
            <p className='mt-5 max-w-3xl text-lg leading-8 whitespace-pre-line text-stone-700'>{content.studyPlan}</p>
          </section>

          <section className='flex flex-col items-start gap-5 rounded-2xl border border-stone-200 bg-white p-7 sm:p-10'>
            <h2 className='font-serif-kr text-2xl leading-snug font-bold'>내 기보도 이렇게 받아 보세요</h2>
            <Button asChild size='lg' className='h-12 px-6 text-base font-bold'>
              <Link href='/#price'>기보 리포트 살펴보기</Link>
            </Button>
          </section>
        </div>
      </main>
    </div>
  );
}
