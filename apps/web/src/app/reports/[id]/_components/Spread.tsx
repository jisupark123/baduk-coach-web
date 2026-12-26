import type { ReactNode } from 'react';

type SpreadProps = {
  left: ReactNode;
  right: ReactNode;
  /** 왼쪽 면의 쪽 번호. 오른쪽 면은 그다음 번호다 */
  page: number;
  leftFooter: string;
  rightFooter: string;
};

const PAGE = 'relative flex min-w-0 flex-col bg-white px-5 sm:px-10 xl:px-15 xl:pt-8 xl:pb-6';
const SHADE = 'pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-multiply max-xl:hidden';
const FOOTER = 'flex justify-between gap-4 pt-6 text-sm text-stone-600 max-xl:hidden';

/**
 * 책을 펼친 두 면. 가운데는 종이가 책등으로 말려 들어간 모양이고, 그늘은 판 위에도 드리운다.
 * 넓은 화면에서는 책의 크기에 꽉 차고, 여백과 쪽 번호를 뺀 글 자리의 높이가 features/reports/book.ts 의 PAGE_HEIGHT 다.
 * 좁은 화면에서는 두 면을 위아래로 이어 한 쪽처럼 보여 준다.
 */
export function Spread({ left, right, page, leftFooter, rightFooter }: SpreadProps) {
  return (
    <div className='grid xl:h-full xl:grid-cols-2'>
      <section
        className={`${PAGE} pt-7 max-xl:rounded-t-sm xl:rounded-l-sm xl:rounded-tr-[110px_9px] xl:rounded-br-[110px_9px] xl:[box-shadow:var(--edge-left)]`}
      >
        <div className='min-h-0 flex-1'>{left}</div>
        <p className={FOOTER}>
          <span>{page}</span>
          <span className='truncate'>{leftFooter}</span>
        </p>
        <div aria-hidden className={`${SHADE} book-gutter-left`} />
      </section>
      <section
        className={`${PAGE} pt-7 pb-5 xl:rounded-tl-[110px_9px] xl:rounded-r-sm xl:rounded-bl-[110px_9px] xl:[box-shadow:var(--edge-right)]`}
      >
        <div className='min-h-0 flex-1'>{right}</div>
        <p className={FOOTER}>
          <span className='truncate'>{rightFooter}</span>
          <span>{page + 1}</span>
        </p>
        <div aria-hidden className={`${SHADE} book-gutter-right`} />
      </section>
    </div>
  );
}
