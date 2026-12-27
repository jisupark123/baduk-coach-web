'use client';

import { useQuery } from '@tanstack/react-query';

import { REPORT_BOARD } from '@/app/_components/home/exampleGame';
import { GoBoardFigure } from '@/app/_components/home/GoBoardFigure';
import { ReportPaper } from '@/app/_components/home/ReportPaper';
import { ReportSamples } from '@/app/_components/home/ReportSamples';

// 공개한 견본이 없을 때 종이에 적는, 리포트에 담기는 내용
const REPORT_CONTENTS = [
  { title: '중요한 장면', body: '이렇게 두면 좋았을 수순을 그리고, 왜 그런지 설명해요.' },
  { title: '총평', body: '잘한 점과 아쉬운 점을 정리해요.' },
  { title: '공부 방향', body: '이 판에서 드러난 약점을 보고 무엇을 공부할지 제안해요.' },
];

/**
 * 기보 리포트가 어떤 모습인지 보여 주는 종이 한 장.
 * 공개한 견본은 브라우저에서 읽는다. 아직 읽지 못했거나 없으면 리포트에 담기는 내용을 보여 준다.
 */
export function ReportGuide() {
  const { data: samples } = useQuery({
    queryKey: ['reports', 'samples'],
    queryFn: async () => {
      const { getPublishedReports } = await import('@/features/reports/api/queries');

      return getPublishedReports();
    },
  });

  if (samples && samples.length > 0) return <ReportSamples samples={samples} />;

  return (
    <div className='mt-12'>
      <ReportPaper title='기보 리포트에 담기는 것'>
        <div className='grid items-center gap-8 md:grid-cols-2'>
          <GoBoardFigure {...REPORT_BOARD} />
          <dl className='flex flex-col gap-6'>
            {REPORT_CONTENTS.map(({ title, body }) => (
              <div key={title}>
                <dt className='font-bold text-emerald-800'>{title}</dt>
                <dd className='mt-1 text-lg leading-8 text-stone-700'>{body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </ReportPaper>
    </div>
  );
}
