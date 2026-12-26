import { BookBlocks } from '@/app/reports/[id]/_components/BookBlocks';
import { Spread } from '@/app/reports/[id]/_components/Spread';
import type { BookSpread } from '@/features/reports/book';

type ClosingSpreadProps = { spread: BookSpread; page: number };

/** 마지막 장 — 총평과 공부 방향. 글이 길면 여러 장에 이어진다 */
export function ClosingSpread({ spread, page }: ClosingSpreadProps) {
  return (
    <Spread
      page={page}
      left={spread.left !== 'board' && <BookBlocks blocks={spread.left} />}
      right={<BookBlocks blocks={spread.right} />}
    />
  );
}
