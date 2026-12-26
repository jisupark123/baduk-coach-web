import type { Review } from '@/app/_components/home/reviews';

function ReviewList({ reviews, isCopy = false }: { reviews: readonly Review[]; isCopy?: boolean }) {
  return (
    // 마지막 박스 뒤에도 같은 간격을 둬야 두 목록이 이어지는 자리가 튀지 않는다
    <ul
      aria-hidden={isCopy || undefined}
      className={`flex shrink-0 gap-5 pr-5 ${isCopy ? 'motion-reduce:hidden' : ''}`}
    >
      {reviews.map(({ body, author, lesson, isSample }) => (
        <li
          key={body}
          className='flex w-80 shrink-0 flex-col justify-between gap-5 rounded-2xl border border-stone-200 bg-white p-6 sm:w-96'
        >
          <p className='leading-7 text-stone-700'>{body}</p>
          <div className='flex items-end justify-between gap-3 text-sm leading-6'>
            <p>
              <span className='block font-bold text-stone-900'>{author}</span>
              <span className='text-stone-600'>{lesson}</span>
            </p>
            {isSample && <span className='rounded-full bg-stone-200 px-3 font-bold text-stone-700'>예시</span>}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * 후기 박스 두 줄이 오른쪽에서 왼쪽으로 천천히 흐른다. 같은 목록을 두 번 이어 붙여 끊김 없이 돈다.
 * 마우스를 올리면 멈추고, 움직임 줄이기를 켠 사람은 직접 옆으로 넘겨 본다.
 */
export function ReviewMarquee({ reviews }: { reviews: readonly Review[] }) {
  const half = Math.ceil(reviews.length / 2);
  const rows = [
    { reviews: reviews.slice(0, half), speed: '[animation-duration:80s]' },
    { reviews: reviews.slice(half), speed: '[animation-duration:100s]' },
  ];

  return (
    <div className='mx-auto mt-12 flex max-w-screen-2xl flex-col gap-5 mask-x-from-95% mask-x-to-100%'>
      {rows.map((row) => (
        <div key={row.speed} className='overflow-hidden motion-reduce:overflow-x-auto'>
          <div
            className={`flex w-max animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none ${row.speed}`}
          >
            <ReviewList reviews={row.reviews} />
            <ReviewList reviews={row.reviews} isCopy />
          </div>
        </div>
      ))}
    </div>
  );
}
