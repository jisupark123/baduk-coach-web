import type { SequenceHistory } from '@dodagames/go';

import { SceneBoard } from '@/app/reports/[id]/_components/SceneBoard';
import { Spread } from '@/app/reports/[id]/_components/Spread';
import type { ReportScene } from '@/features/reports/content';
import { cn } from '@/shared/utils/css';

type HighlightSpreadProps = {
  title: string;
  info: string;
  summary: string;
  scenes: ReportScene[];
  history: SequenceHistory | null;
  onOpenScene: (index: number) => void;
};

// 한 면에 들어가는 만큼만 앞에서부터 보여 준다. 나머지는 책갈피로 연다
const HIGHLIGHT_COUNT = 3;
const CROP_LINES = 13;
// 이보다 긴 제목은 총평과 함께 한 면에 들어가게 줄인다
const LONG_TITLE = 30;

/** 첫 장 — 리포트의 제목과 총평, 눈여겨볼 장면들 */
export function HighlightSpread({ title, info, summary, scenes, history, onOpenScene }: HighlightSpreadProps) {
  return (
    <Spread
      page={2}
      leftFooter='사범님이 쓴 기보 리포트'
      rightFooter='하이라이트'
      left={
        <div className='flex h-full flex-col justify-center'>
          <h1
            className={cn(
              'font-serif-kr text-4xl leading-tight font-black text-balance wrap-anywhere',
              title.length > LONG_TITLE ? 'xl:text-3xl xl:leading-tight' : 'xl:text-5xl xl:leading-tight',
            )}
          >
            {title}
          </h1>
          {info && <p className='mt-4 text-stone-600'>{info}</p>}
          {/* 문단 사이 빈 줄을 없애야 줄임표만 한 줄에 남지 않는다 */}
          <p
            className={cn(
              'mt-8 text-lg leading-8 wrap-anywhere whitespace-pre-line text-stone-700',
              title.length > LONG_TITLE ? 'line-clamp-4' : 'line-clamp-8',
            )}
          >
            {summary.trim().replace(/\s*\n\s*/g, '\n')}
          </p>
        </div>
      }
      right={
        <>
          <h2 className='font-serif-kr text-2xl leading-snug font-bold'>이 판의 하이라이트</h2>
          <ol className='mt-4 flex flex-col gap-4'>
            {scenes.slice(0, HIGHLIGHT_COUNT).map(({ id, moveNumber, title: sceneTitle }, index) => (
              <li key={id}>
                <button
                  type='button'
                  onClick={() => onOpenScene(index)}
                  className='group flex w-full cursor-pointer items-center gap-5 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
                >
                  <span aria-hidden className='w-2/5 max-w-40 shrink-0'>
                    <SceneBoard history={history} moveNumber={moveNumber} cropLines={CROP_LINES} label='' />
                  </span>
                  <span className='min-w-0'>
                    <span className='block text-sm text-stone-600'>실전 {moveNumber}수</span>
                    <span className='mt-1 line-clamp-3 font-serif-kr text-xl leading-normal font-bold text-balance wrap-anywhere group-hover:underline'>
                      {sceneTitle || `장면 ${index + 1}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      }
    />
  );
}
