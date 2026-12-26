import { useEffect, useRef } from 'react';

import { cn } from '@/shared/utils/css';

export type BookTab = {
  name: string;
  /** e2e 가 책갈피를 찾는 `data-testid` */
  testId?: string;
  /** 아직 덜 채운 곳이면 이름 옆에 점을 찍는다 */
  incomplete?: boolean;
};

type BookTabsProps = {
  tabs: BookTab[];
  /** 켜진 책갈피의 순번. 켜진 것이 없으면 -1 */
  current: number;
  /** 책갈피가 붙는 쪽 */
  side: 'left' | 'right';
  onSelect: (index: number) => void;
  /** 붙는 자리에 맞춘 위치와 높이 */
  className?: string;
};

/** 책이나 판 옆에 붙은 책갈피. 읽은 장의 책갈피도 반대쪽으로 옮기지 않는다. 장면이 많으면 정해 준 높이 안에서 책갈피만 따로 스크롤된다 */
export function BookTabs({ tabs, current, side, onSelect, className }: BookTabsProps) {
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
      className={cn(
        'flex flex-col gap-2 overflow-y-auto pb-1 [scrollbar-width:none]',
        side === 'left' ? '-mr-1 pl-1' : '-ml-1 pr-1',
        className,
      )}
    >
      {tabs.map(({ name, testId, incomplete }, index) => (
        <button
          key={name}
          type='button'
          data-testid={testId}
          aria-current={index === current ? 'page' : undefined}
          onClick={() => onSelect(index)}
          className={cn(
            // 휴대폰에서는 폭을 아끼려고 세로로 쓴다
            'flex shrink-0 cursor-pointer items-center gap-1.5 py-3 text-sm font-medium shadow-sm shadow-stone-900/30 outline-none [text-orientation:upright] [word-spacing:-0.5em] [writing-mode:vertical-rl] focus-visible:inset-ring-3 focus-visible:inset-ring-stone-500 sm:h-11 sm:w-26 sm:py-0 sm:[word-spacing:normal] sm:[writing-mode:horizontal-tb]',
            side === 'left' ? 'rounded-l-sm pr-3 pl-1 sm:pl-3' : 'rounded-r-sm pr-1 pl-3 sm:pl-5',
            index === current
              ? 'bg-emerald-800 font-bold text-white'
              : cn(
                  'from-stone-300 to-stone-50 to-25% text-stone-900 hover:to-white',
                  side === 'left' ? 'bg-linear-to-l' : 'bg-linear-to-r',
                ),
          )}
        >
          {name}
          {incomplete && (
            <span
              role='img'
              aria-label='덜 채움'
              title='덜 채움'
              className={cn('size-2 shrink-0 rounded-full', index === current ? 'bg-amber-400' : 'bg-amber-600')}
            />
          )}
        </button>
      ))}
    </nav>
  );
}
