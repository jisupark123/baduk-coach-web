import type { ReactNode } from 'react';
import { Link2 } from 'lucide-react';

import { DetailDialog } from '@/app/_components/home/DetailDialog';
import { BLACK, STUDENT_CURSOR, TEACHER_CURSOR, VARIATIONS, WHITE } from '@/app/_components/home/exampleGame';
import { GoBoardFigure } from '@/app/_components/home/GoBoardFigure';
import { ReviewRoomVideo } from '@/app/_components/home/ReviewRoomVideo';
import { cn } from '@/shared/utils/css';

export type Item = { title: string; body: string };

const LESSON_MODES: readonly { name: string; time: string; detail: string; steps: readonly Item[] }[] = [
  {
    name: '복기 레슨',
    time: '1시간',
    detail: '이미 둔 판으로 수업해요. 수업 시간을 모두 복기에 써요.',
    steps: [
      { title: '복기하고 싶은 기보를 골라요', body: '이긴 판도 진 판도 괜찮아요.' },
      { title: '기보를 복기실에 올려요', body: '기보 파일(SGF)을 올리면 그 판이 그대로 열려요.' },
    ],
  },
  {
    name: '대국 + 복기 레슨',
    time: '2시간',
    detail: '사범님이 직접 상대해 보고, 방금 둔 판으로 수업해요.',
    steps: [
      { title: '사범님과 1:1로 대국해요', body: '약 1시간 동안 평소 두던 대로 두면 돼요.' },
      { title: '방금 둔 판을 복기실에서 함께 봐요', body: '남은 시간에 수순을 넘기며 중요한 장면에서 멈춰요.' },
    ],
  },
];

const REVIEW_ROOM_POINTS: readonly Item[] = [
  { title: '서로의 커서가 보여요', body: '사범님이 어디를 보고 있는지 판 위에서 바로 알 수 있어요.' },
  { title: '같은 장면을 함께 봐요', body: '누가 수순을 넘기든 두 사람의 판이 함께 넘어가요.' },
  {
    title: '설치 없이 링크로 들어와요',
    body: '초대 링크를 열고 사범님이 승인하면 바로 들어와요. 로그인하지 않아도 돼요.',
  },
];

const REASON_STEPS: readonly Item[] = [
  { title: '막혔던 장면에서 멈춰요', body: '그때 무엇을 고민했는지 이야기해요.' },
  { title: '내가 생각한 수를 놓아 봐요', body: '사범님이 이어서 놓으며 그다음에 어떻게 되는지 보여 줘요.' },
  { title: '생각하는 순서를 배워요', body: '어디부터 보고 어떤 순서로 생각할지 사범님이 짚어 줘요.' },
];

const NEXT_GAME_STEPS: readonly Item[] = [
  { title: '되풀이되는 실수를 짚어요', body: '비슷한 실수가 어디서 나왔는지 판 위에서 다시 봐요.' },
  { title: '다음 대국에서 해 볼 것을 정해요', body: '수업에서 배운 것 가운데 바로 써 볼 것을 골라요.' },
  { title: '숙제는 없어요', body: '평소처럼 두면서 해 보면 돼요.' },
];

export function NumberedList({ items }: { items: readonly Item[] }) {
  return (
    <ol className='flex flex-col gap-5'>
      {items.map(({ title, body }, index) => (
        <li key={title} className='flex gap-4'>
          <span aria-hidden className='font-serif-kr text-xl leading-7 font-bold text-emerald-800'>
            {index + 1}
          </span>
          <div>
            <h4 className='text-lg leading-7 font-bold'>{title}</h4>
            <p className='leading-7 text-stone-600'>{body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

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

// 내가 먼저 놓고 사범님이 이어서 놓는 순서
const STUDENT_FIRST = VARIATIONS.map((stone) => ({
  ...stone,
  by: stone.by === 'teacher' ? ('student' as const) : ('teacher' as const),
}));

const MINI_CARD = 'flex flex-1 flex-col gap-3 rounded-xl border border-stone-200 bg-white p-3';
const MINI_LABEL = 'text-center text-sm leading-6 font-bold text-stone-900';

const STEPS: readonly (Item & { figure: ReactNode; dialog: ReactNode })[] = [
  {
    title: '복기할 판을 준비해요',
    body: '복기 레슨은 내가 둔 판을 가져오고, 대국 + 복기 레슨은 사범님과 한 판을 둬요.',
    figure: (
      <div className='flex items-stretch gap-3'>
        <div className={MINI_CARD}>
          <GoBoardFigure cols={5} rows={5} black={BLACK} white={WHITE} label='내가 이미 둔 바둑판' />
          <p className={MINI_LABEL}>
            복기 레슨
            <span className='block font-normal text-stone-600'>1시간</span>
          </p>
        </div>
        <div className={MINI_CARD}>
          <GoBoardFigure
            cols={5}
            rows={5}
            black={[[3, 3]]}
            white={[[2, 2]]}
            label='사범님과 이제 막 두기 시작한 바둑판'
          />
          <p className={MINI_LABEL}>
            대국 + 복기 레슨
            <span className='block font-normal text-stone-600'>2시간</span>
          </p>
        </div>
      </div>
    ),
    dialog: (
      <DetailDialog
        wide
        subject='복기할 판'
        title='두 가지 레슨 중에 골라요'
        description='레슨 체험하기는 복기 레슨과 같은 방식으로 1시간 동안 해요.'
      >
        <div className='grid gap-4 md:grid-cols-2'>
          {LESSON_MODES.map(({ name, time, detail, steps }) => (
            <section key={name} className='flex flex-col gap-5 rounded-xl border border-stone-200 p-5'>
              <div>
                <h3 className='flex items-baseline gap-2 font-serif-kr text-xl font-bold'>
                  {name}
                  <span className='font-sans-kr text-base text-emerald-800'>{time}</span>
                </h3>
                <p className='mt-1 leading-7 text-stone-600'>{detail}</p>
              </div>
              <NumberedList items={steps} />
            </section>
          ))}
        </div>
      </DetailDialog>
    ),
  },
  {
    title: '같은 판에서 만나요',
    body: '링크를 열면 사범님과 같은 판이 보여요. 복기실은 설치 없이 바로 들어와요.',
    figure: (
      <div className='overflow-hidden rounded-xl border border-stone-300 bg-white'>
        <p className='flex items-center gap-2 border-b border-stone-200 bg-stone-50 px-4 py-2 text-sm text-stone-600'>
          <Link2 aria-hidden className='size-4' />
          hansu.app
        </p>
        <div className='p-3'>
          <GoBoardFigure
            cols={9}
            rows={6}
            black={BLACK}
            white={WHITE}
            cursors={[
              { ...TEACHER_CURSOR, at: [4.4, 3.4] },
              { ...STUDENT_CURSOR, at: [7.2, 2.6] },
            ]}
            label='사범님과 나의 커서가 함께 보이는 복기실 바둑판'
          />
        </div>
      </div>
    ),
    dialog: (
      <DetailDialog
        wide
        subject='복기실'
        title='실제 복기실이에요'
        description='학생이 보는 화면을 녹화했어요. 분홍색 커서가 사범님이에요.'
      >
        <ReviewRoomVideo />
        <ul className='grid gap-5 md:grid-cols-3'>
          {REVIEW_ROOM_POINTS.map(({ title, body }) => (
            <li key={title}>
              <h3 className='text-lg leading-7 font-bold'>{title}</h3>
              <p className='mt-1 leading-7 text-stone-600'>{body}</p>
            </li>
          ))}
        </ul>
      </DetailDialog>
    ),
  },
  {
    title: '직접 놓아 보며 이유를 찾아요',
    body: '내가 생각한 수를 놓으면 사범님이 이어서 놓으며 왜 그런지 설명해 줘요.',
    figure: (
      <div className='relative sm:pb-8'>
        <GoBoardFigure
          cols={9}
          rows={7}
          black={BLACK}
          white={WHITE}
          variations={STUDENT_FIRST}
          label='사범님과 내가 번갈아 놓은 수에 순서가 적힌 바둑판'
        />
        <Speech by='teacher'>이 수를 두면 다음은 어떻게 될까요?</Speech>
      </div>
    ),
    dialog: (
      <DetailDialog
        subject='이유를 찾는 과정'
        title='정답보다 이유를 먼저 봐요'
        description='좋은 수만 알려 주지 않고, 왜 그런지 판 위에서 함께 확인해요.'
      >
        <NumberedList items={REASON_STEPS} />
      </DetailDialog>
    ),
  },
  {
    title: '다음 판에서 해 볼 것을 정해요',
    body: '오늘 배운 것 가운데 다음 대국에서 바로 써 볼 것을 골라요.',
    figure: (
      <div className='relative sm:pb-8'>
        <GoBoardFigure
          cols={9}
          rows={7}
          black={BLACK}
          white={WHITE}
          mark={[5, 4]}
          label='다시 볼 자리가 표시된 바둑판'
        />
        <Speech by='student'>다음에는 여기부터 볼게요.</Speech>
      </div>
    ),
    dialog: (
      <DetailDialog
        subject='수업 마무리'
        title='배운 것을 다음 판으로 이어 가요'
        description='수업이 끝나기 전에 오늘 본 장면을 함께 정리해요.'
      >
        <NumberedList items={NEXT_GAME_STEPS} />
      </DetailDialog>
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
              <p className='mb-3 text-lg leading-8 text-stone-600'>{body}</p>
              {dialog}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
