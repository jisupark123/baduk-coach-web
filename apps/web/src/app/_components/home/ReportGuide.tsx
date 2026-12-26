import { BLACK, WHITE } from '@/app/_components/home/exampleGame';
import { GoBoardFigure } from '@/app/_components/home/GoBoardFigure';
import { ReportPaper } from '@/app/_components/home/ReportPaper';
import { ReportSamples } from '@/app/_components/home/ReportSamples';
import type { ReportSample } from '@/features/reports/api/queries';

// 공개한 견본이 없을 때 종이에 적는, 리포트에 담기는 내용
const REPORT_CONTENTS = [
  { title: '중요한 장면', body: '이렇게 두면 좋았을 수순을 그리고, 왜 그런지 설명해요.' },
  { title: '총평', body: '잘한 점과 아쉬운 점을 정리해요.' },
  { title: '공부 방향', body: '이 판에서 드러난 약점을 보고 무엇을 공부할지 제안해요.' },
];

type ReportGuideProps = {
  /** 공개한 견본. 없으면 리포트에 담기는 내용을 대신 보여 준다 */
  samples: readonly ReportSample[];
};

/** 기보 리포트가 어떤 모습인지 보여 주는 종이 한 장 */
export function ReportGuide({ samples }: ReportGuideProps) {
  if (samples.length > 0) return <ReportSamples samples={samples} />;

  return (
    <div className='mt-12'>
      <ReportPaper title='기보 리포트에 담기는 것'>
        <div className='grid items-center gap-8 md:grid-cols-2'>
          <GoBoardFigure
            cols={9}
            rows={7}
            black={BLACK}
            white={WHITE}
            mark={[5, 4]}
            label='사범님이 중요한 자리를 표시한 바둑판'
          />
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
