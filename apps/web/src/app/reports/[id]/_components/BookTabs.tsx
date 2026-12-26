import { useEffect, useRef } from 'react';

import { cn } from '@/shared/utils/css';

type BookTabsProps = { names: string[]; current: number; onSelect: (index: number) => void };

/** 책 오른쪽에 붙은 책갈피. 읽은 장의 책갈피도 왼쪽으로 옮기지 않는다. 장면이 많으면 책 높이 안에서 책갈피만 따로 스크롤된다 */
export function BookTabs({ names, current, onSelect }: BookTabsProps) {
  const navRef = useRef<HTMLElement>(null);

  // 넘친 책갈피 중 지금 장의 것을 보이게 한다. scrollIntoView 는 페이지까지 움직여서 쓰지 않는다
  useEffect(() => {
    const nav = navRef.current;
    const tab = nav?.children[current];

    if (!nav || !tab) return;

    const navBox = nav.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();

    if (tabBox.top < navBox.top) nav.scrollTop -= navBox.top - tabBox.top;
    if (tabBox.bottom > navBox.bottom) nav.scrollTop += tabBox.bottom - navBox.bottom;
  }, [current]);

  return (
    <nav
      ref={navRef}
      aria-label='책갈피'
      className='sticky top-4 mt-6 -ml-1 flex max-h-[min(100svh-2rem,28rem)] flex-col gap-2 overflow-y-auto pr-1 pb-1 [scrollbar-width:none] xl:mt-12 xl:max-h-[min(100svh-10rem,36rem)] xl:gap-4'
    >
      {names.map((name, index) => (
        <button
          key={name}
          type='button'
          aria-current={index === current ? 'page' : undefined}
          onClick={() => onSelect(index)}
          className={cn(
            // 휴대폰에서는 폭을 아끼려고 세로로 쓴다
            'flex shrink-0 cursor-pointer items-center rounded-r-sm pt-3 pr-1 pb-3 pl-3 text-sm font-medium shadow-sm shadow-stone-900/30 outline-none [text-orientation:upright] [word-spacing:-0.5em] [writing-mode:vertical-rl] focus-visible:inset-ring-3 focus-visible:inset-ring-stone-500 sm:h-11 sm:w-26 sm:pt-0 sm:pb-0 sm:pl-5 sm:[word-spacing:normal] sm:[writing-mode:horizontal-tb]',
            index === current
              ? 'bg-emerald-800 font-bold text-white'
              : 'bg-linear-to-r from-stone-300 to-stone-50 to-25% text-stone-900 hover:to-white',
          )}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}
