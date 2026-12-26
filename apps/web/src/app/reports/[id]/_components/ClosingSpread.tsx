import { BookBlocks } from '@/app/reports/[id]/_components/BookBlocks';
import { Spread } from '@/app/reports/[id]/_components/Spread';
import type { BookSpread } from '@/features/reports/book';

type ClosingSpreadProps = { title: string; spread: BookSpread; page: number };

/** 마지막 장 — 총평과 공부 방향. 글이 길면 여러 장에 이어진다 */
export function ClosingSpread({ title, spread, page }: ClosingSpreadProps) {
  return (
    <Spread
      page={page}
      leftFooter={title}
      rightFooter='총평과 공부 방향'
      left={spread.left !== 'board' && <BookBlocks blocks={spread.left} />}
      right={<BookBlocks blocks={spread.right} />}
    />
  );
}
