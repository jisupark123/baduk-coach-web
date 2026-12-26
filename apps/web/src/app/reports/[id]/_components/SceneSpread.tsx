import type { SequenceHistory } from '@dodagames/go';

import { BookBlocks } from '@/app/reports/[id]/_components/BookBlocks';
import { SceneBoard } from '@/app/reports/[id]/_components/SceneBoard';
import { Spread } from '@/app/reports/[id]/_components/Spread';
import type { BookSpread } from '@/features/reports/book';
import type { ReportScene } from '@/features/reports/content';

type SceneSpreadProps = {
  title: string;
  /** 책갈피에 적힌 이름 (장면 1) */
  name: string;
  scene: ReportScene;
  spread: BookSpread;
  history: SequenceHistory | null;
  page: number;
};

/** 장면 한 장 — 왼쪽은 실전의 판, 오른쪽은 설명과 참고도. 내용이 넘치면 다음 장의 두 면에 이어진다 */
export function SceneSpread({ title, name, scene, spread, history, page }: SceneSpreadProps) {
  const { moveNumber, variations } = scene;
  const heading = scene.title || name;
  const boards = history ? { heading, history, variations } : undefined;

  return (
    <Spread
      page={page}
      leftFooter={title}
      rightFooter={name}
      left={
        spread.left === 'board' ? (
          <div className='flex h-full flex-col'>
            <p className='text-sm font-bold text-emerald-800'>실전 {moveNumber}수</p>
            <h2 className='mt-1 mb-5 font-serif-kr text-2xl leading-snug font-bold text-balance wrap-anywhere sm:text-3xl sm:leading-snug'>
              {heading}
            </h2>
            {/* 제목이 길면 남은 높이에 맞춰 판을 줄인다 */}
            <div className='xl:[container-type:size] xl:min-h-0 xl:flex-1'>
              <div className='mx-auto xl:w-[min(100cqw,100cqh)]'>
                <SceneBoard
                  history={history}
                  moveNumber={moveNumber}
                  label={`${heading}, ${moveNumber}수까지 둔 바둑판`}
                />
              </div>
            </div>
          </div>
        ) : (
          <BookBlocks blocks={spread.left} scene={boards} />
        )
      }
      right={<BookBlocks blocks={spread.right} scene={boards} />}
    />
  );
}
