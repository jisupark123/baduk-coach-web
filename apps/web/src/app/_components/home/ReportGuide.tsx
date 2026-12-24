import { ArrowRight, PenLine } from 'lucide-react';
import Link from 'next/link';

import { DetailDialog } from '@/app/_components/home/DetailDialog';
import { BLACK, WHITE } from '@/app/_components/home/exampleGame';
import { GoBoardFigure } from '@/app/_components/home/GoBoardFigure';
import { type Item, NumberedList } from '@/app/_components/home/LessonSteps';

const REPORT_STEPS: readonly Item[] = [
  { title: '내 기보를 보내요', body: '왜 졌는지 궁금한 판, 잘 뒀는지 확인하고 싶은 판이면 돼요.' },
  { title: '사범님이 직접 분석해요', body: '중요한 장면을 골라, 이렇게 두면 좋았을 수순까지 그려요.' },
  { title: '리포트로 받아 봐요', body: '총평과 앞으로의 공부 방향까지 담아 보내 드려요.' },
];

const REPORT_POINTS: readonly Item[] = [
  { title: '사범님이 직접 써요', body: '내가 보낸 판을 사범님이 직접 보고 써요.' },
  { title: '중요한 장면을 참고도와 함께 봐요', body: '좋은 수만 알려 주지 않고, 왜 그런지 설명해요.' },
  { title: '판 전체를 돌아봐요', body: '총평에서 잘한 점과 아쉬운 점을 정리해요.' },
  { title: '무엇을 공부할지 알려 줘요', body: '이 판에서 드러난 약점을 보고 공부 방향을 제안해요.' },
  {
    title: '레슨에도 들어 있어요',
    body: '주 1회 레슨에는 1판, 주 2회 레슨에는 2판이 들어 있어요. 레슨 없이 기보 리포트만 신청할 수도 있어요.',
  },
];

// 리포트의 글을 대신하는 줄. 실제 견본이 아니라서 읽을 수 있는 글을 넣지 않는다
const TEXT_LINES = ['w-full', 'w-11/12', 'w-4/5'];

type ReportGuideProps = {
  /** 공개한 견본. 없으면 견본 자리를 보이지 않는다 */
  samples: readonly { id: string; title: string }[];
};

/** 기보 분석 트랙이 진행되는 순서 */
export function ReportGuide({ samples }: ReportGuideProps) {
  return (
    <div className='mt-12 grid overflow-hidden rounded-2xl border border-stone-200 bg-white md:grid-cols-2'>
      <div className='flex items-center bg-stone-200/60 p-5 sm:p-8'>
        <div className='mx-auto w-full max-w-sm rounded-xl border border-stone-200 bg-white p-5 shadow-lg shadow-stone-900/10 sm:p-6'>
          <p className='mb-4 flex items-center gap-2 font-serif-kr text-lg font-bold text-stone-900'>
            <PenLine aria-hidden className='size-5 text-emerald-800' />
            기보 리포트
          </p>
          <GoBoardFigure
            cols={9}
            rows={6}
            black={BLACK}
            white={WHITE}
            mark={[5, 4]}
            label='사범님이 중요한 자리를 표시한 바둑판'
          />
          <div aria-hidden className='mt-5 flex flex-col gap-3'>
            {TEXT_LINES.map((width) => (
              <span key={width} className={`h-2.5 rounded-full bg-stone-200 ${width}`} />
            ))}
          </div>
        </div>
      </div>
      <div className='flex flex-col items-start justify-center gap-8 p-7 sm:p-10'>
        <NumberedList items={REPORT_STEPS} />
        {samples.length > 0 && (
          <div className='w-full'>
            <h3 className='font-bold'>리포트 견본</h3>
            <ul className='mt-2 divide-y divide-stone-200 border-y border-stone-200'>
              {samples.map(({ id, title }) => (
                <li key={id}>
                  <Link
                    href={`/reports/${id}`}
                    className='flex items-center justify-between gap-4 py-3 leading-7 font-medium text-emerald-800 hover:underline'
                  >
                    {title}
                    <ArrowRight aria-hidden className='size-4 shrink-0' />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <DetailDialog
          subject='기보 리포트'
          title='사범님이 쓰는 기보 리포트예요'
          description='약속 시간을 잡지 않아도 사범님의 설명을 받아 볼 수 있어요.'
        >
          <ul className='flex flex-col gap-5'>
            {REPORT_POINTS.map(({ title, body }) => (
              <li key={title}>
                <h3 className='text-lg leading-7 font-bold'>{title}</h3>
                <p className='mt-1 leading-7 text-stone-600'>{body}</p>
              </li>
            ))}
          </ul>
        </DetailDialog>
      </div>
    </div>
  );
}
