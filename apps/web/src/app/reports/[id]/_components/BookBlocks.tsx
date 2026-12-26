import type { SequenceHistory } from '@dodagames/go';
import Link from 'next/link';

import { type BlockGap, type BookPage, gapBefore } from '@/features/reports/book';
import { ReportBoard } from '@/features/reports/components/ReportBoard';
import type { ReportVariation } from '@/features/reports/content';
import { cropAround } from '@/features/reports/crop';
import { playVariation } from '@/features/reports/game';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

const CROP_LINES = 11;

/** 면을 나눌 때 글 높이를 재는 곳과 함께 쓴다 */
export const TEXT_CLASS = {
  body: 'text-lg leading-8 wrap-anywhere whitespace-pre-line text-stone-700',
  note: 'leading-7 wrap-anywhere whitespace-pre-line text-stone-700',
} as const;

// 간격과 판의 크기는 features/reports/book.ts 의 값과 같아야 한다
const GAP_CLASS: Record<BlockGap, string> = {
  none: '',
  note: 'mt-3',
  heading: 'mt-5',
  variation: 'mt-8',
  divider: 'mt-7 border-t border-stone-300 pt-7',
  cta: 'mt-10 border-t border-stone-300 pt-7',
};

/** 참고도에서 크게 보여 줄 부분. 자를 수 없으면 null */
export function variationCrop(history: SequenceHistory, variation: ReportVariation) {
  const { board, sequence } = playVariation(history, variation);

  return { board, sequence, crop: cropAround(sequence.moves, board.dimension, CROP_LINES) };
}

type VariationProps = {
  history: SequenceHistory;
  variation: ReportVariation;
  comment: string;
  heading: string;
  name: string;
};

/** 참고도 하나. 번호가 잘 보이게 수순 둘레만 크게 보여 주고, 자를 수 없으면 판 전체를 설명 위에 크게 놓는다 */
function Variation({ history, variation, comment, heading, name }: VariationProps) {
  const { board, sequence, crop } = variationCrop(history, variation);

  return (
    <div className={cn('grid items-start gap-5', crop && 'sm:grid-cols-5 xl:grid-cols-[17rem_minmax(0,1fr)]')}>
      <div className={cn(crop ? 'sm:col-span-3 xl:col-span-1' : 'xl:w-96')}>
        <ReportBoard
          board={board}
          numbered={sequence}
          crop={crop}
          label={`${heading}의 ${name}, ${sequence.moves.length}수`}
        />
      </div>
      <div className={cn('min-w-0', crop && 'sm:col-span-2 xl:col-span-1')}>
        <h3 className='text-lg font-bold'>{name}</h3>
        {comment && <p className={cn('mt-1', TEXT_CLASS.note)}>{comment}</p>}
      </div>
    </div>
  );
}

type BookBlocksProps = {
  blocks: BookPage;
  /** 참고도가 있는 면에만 넘긴다 */
  scene?: { heading: string; history: SequenceHistory; variations: ReportVariation[] } | undefined;
};

/** 한 면에 담긴 글과 참고도 */
export function BookBlocks({ blocks, scene }: BookBlocksProps) {
  return blocks.map((block, index) => (
    <div key={index} className={GAP_CLASS[gapBefore(blocks[index - 1], block)]}>
      {block.kind === 'text' && <p className={TEXT_CLASS[block.style]}>{block.text}</p>}
      {block.kind === 'heading' && <h2 className='font-serif-kr text-3xl leading-snug font-bold'>{block.text}</h2>}
      {block.kind === 'variation' && scene && (
        <Variation
          history={scene.history}
          variation={scene.variations[block.index]}
          comment={block.comment}
          heading={scene.heading}
          name={`참고도 ${block.index + 1}`}
        />
      )}
      {block.kind === 'cta' && (
        <div className='flex flex-wrap items-center justify-between gap-4'>
          <p className='font-serif-kr text-xl leading-snug font-bold'>내 기보도 이렇게 받아 보세요</p>
          <Button asChild size='lg' className='h-12 px-6 text-base font-bold'>
            <Link href='/#report-price'>기보 리포트 살펴보기</Link>
          </Button>
        </div>
      )}
    </div>
  ));
}
