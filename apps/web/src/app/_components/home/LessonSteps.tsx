import type { ReactNode } from 'react';

import {
  STEP_PREPARE_BOARD,
  STEP_REVIEW_BOARD,
  STEP_STUDY_BOARD,
  STEP_TRY_BOARD,
} from '@/app/_components/home/exampleGame';
import { GoBoardFigure } from '@/app/_components/home/GoBoardFigure';
import { ReviewRoomDialog } from '@/app/_components/home/ReviewRoomDialog';
import { cn } from '@/shared/utils/css';

type Item = { title: string; body: string };

/** 그림 위에 얹는 말풍선. 색은 판 위의 참가자 색과 같다 */
function Speech({ by, children }: { by: 'teacher' | 'student'; children: ReactNode }) {
  return (
    <p className='mt-3 flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm leading-6 font-bold text-stone-900 shadow-lg shadow-stone-900/10 sm:absolute sm:inset-x-4 sm:bottom-0 sm:mt-0 sm:text-base'>
      <span
        className={cn(
          'shrink-0 rounded-full px-3 py-0.5 text-sm text-white',
          by === 'teacher' ? 'bg-pink-600' : 'bg-blue-600',
        )}
      >
        {by === 'teacher' ? '사범님' : '나'}
      </span>
      {children}
    </p>
  );
}

const STEPS: readonly (Item & { figure: ReactNode; dialog?: ReactNode })[] = [
  {
    title: '복기할 판을 준비해요',
    body: '내가 둔 판을 가져오거나, 사범님과 한 판을 둬요.',
    figure: <GoBoardFigure {...STEP_PREPARE_BOARD} />,
  },
  {
    title: '같은 판에서 복기해요',
    body: '오프라인 복기의 경험을 최대한 녹여냈어요. 서로 보는 곳도, 놓은 수도 바로 보여요.',
    figure: <GoBoardFigure {...STEP_REVIEW_BOARD} />,
    dialog: <ReviewRoomDialog buttonText='자세히 보기' place='lesson_steps' />,
  },
  {
    title: '짚어 주고, 함께 놓아 봐요',
    body: '사범님이 중요한 장면을 짚고 왜 그런지 설명해 줘요. 궁금한 수는 직접 놓아 보며 물어볼 수 있어요.',
    figure: (
      <div className='relative sm:pb-8'>
        <GoBoardFigure {...STEP_TRY_BOARD} />
        <Speech by='teacher'>이 수를 두면 다음은 어떻게 될까요?</Speech>
      </div>
    ),
  },
  {
    title: '공부 방향을 정해 줘요',
    body: '복기한 판의 내용을 바탕으로, 지금 나에게 필요한 공부가 무엇인지 사범님이 알려 줘요.',
    figure: (
      <div className='relative sm:pb-8'>
        <GoBoardFigure {...STEP_STUDY_BOARD} />
        <Speech by='teacher'>이 모양에 대해 더 공부해 봐요.</Speech>
      </div>
    ),
  },
];

/** 수업이 진행되는 순서. 넓은 화면에서는 박스와 그림이 왼쪽, 오른쪽으로 번갈아 놓인다 */
export function LessonSteps() {
  return (
    <ol className='mt-14 flex flex-col gap-6 lg:gap-8'>
      {STEPS.map(({ title, body, figure, dialog }, index) => {
        const isReversed = index % 2 === 1;

        return (
          <li
            key={title}
            className={cn(
              'grid overflow-hidden rounded-2xl border border-stone-200 bg-white md:grid-cols-2 lg:w-11/12',
              isReversed && 'lg:self-end',
            )}
          >
            <div className={cn('flex items-center bg-stone-200/60 p-5 sm:p-8', isReversed && 'md:order-last')}>
              <div className='mx-auto w-full max-w-md'>{figure}</div>
            </div>
            <div className='flex flex-col items-start justify-center gap-3 p-7 sm:p-10'>
              <span aria-hidden className='font-serif-kr text-3xl font-bold text-emerald-800'>
                {index + 1}
              </span>
              <h3 className='font-serif-kr text-2xl leading-snug font-bold text-stone-900'>{title}</h3>
              <p className='text-lg leading-8 text-stone-600'>{body}</p>
              {dialog && <div className='mt-3'>{dialog}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
