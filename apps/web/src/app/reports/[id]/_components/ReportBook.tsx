'use client';

import { type CSSProperties, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import { TEXT_CLASS } from '@/app/reports/[id]/_components/BookBlocks';
import { ClosingSpread } from '@/app/reports/[id]/_components/ClosingSpread';
import { HighlightSpread } from '@/app/reports/[id]/_components/HighlightSpread';
import { SceneSpread } from '@/app/reports/[id]/_components/SceneSpread';
import { TurnButton } from '@/app/reports/[id]/_components/TurnButton';
import { continuousLayout, useBookLayout } from '@/app/reports/[id]/_components/useBookLayout';
import { track } from '@/features/analytics/track';
import { BookTabs } from '@/features/reports/components/BookTabs';
import type { ReportContent } from '@/features/reports/content';
import { parseReportGame } from '@/features/reports/game';
import { useIsWide } from '@/shared/hooks/use-is-wide';
import { cn } from '@/shared/utils/css';

type ReportBookProps = {
  /** 어디까지 읽었는지 기록할 때 쓴다. 편집 화면의 미리보기는 넘기지 않는다 */
  reportId?: string;
  title: string;
  /** 대국자와 결과 한 줄. 없으면 빈 문자열 */
  info: string;
  sgf: string;
  content: ReportContent;
};

const EDGE_COLORS = ['var(--color-stone-300)', 'var(--color-white)'];
const EDGE_MIN = 2;
const EDGE_MAX = 8;

const SIDE = 'self-center px-2.5 max-xl:hidden';

/** 아래에 겹쳐 보이는 종이들. `side`가 -1이면 왼쪽, 1이면 오른쪽으로 쌓인다 */
function paperEdge(count: number, side: -1 | 1) {
  return Array.from(
    { length: count },
    (_, index) => `${side * (index + 1)}px ${index + 1}px 0 ${EDGE_COLORS[index % 2]}`,
  ).join(', ');
}

/**
 * 펼친 책 모양의 리포트. 하이라이트, 장면들, 총평의 순서이고 장은 애니메이션 없이 바로 바뀐다. ←/→ 키로도 넘긴다.
 * 넓은 화면에서는 책의 크기가 늘 같고 넘치는 내용은 다음 장으로 이어진다. 좁은 화면에서는 책갈피마다 한 줄로 이어 읽는다.
 */
export function ReportBook({ reportId, title, info, sgf, content }: ReportBookProps) {
  const { scenes, summary } = content;
  const history = useMemo(() => parseReportGame(sgf), [sgf]);
  const isWide = useIsWide();
  const bookRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const openedChaptersRef = useRef(new Set([0]));
  const measured = useBookLayout(probeRef, content, history, isWide);
  const layout = useMemo(() => measured ?? continuousLayout(content, history !== null), [measured, content, history]);
  // 화면 너비가 바뀌어 면이 다시 나뉘어도 읽던 책갈피에 머물게, 순번 대신 책갈피와 그 안의 몇 번째 장인지를 기억한다
  const [place, setPlace] = useState({ chapter: 0, part: 0 });

  const names = ['하이라이트', ...scenes.map(({ moveNumber }) => `${moveNumber}수`), '총평'];
  const { chapter } = place;
  const parts = chapter > 0 ? layout[chapter - 1] : [];
  const part = Math.min(place.part, Math.max(parts.length - 1, 0));
  const spread = parts[part];

  const places = [{ chapter: 0, part: 0 }].concat(
    layout.flatMap((spreads, index) => spreads.map((_, order) => ({ chapter: index + 1, part: order }))),
  );
  const current = places.findIndex((item) => item.chapter === chapter && item.part === part);
  const last = places.length - 1;
  const page = current * 2 + 2;
  // 읽은 만큼 왼쪽 종이가 두꺼워지고 오른쪽이 얇아진다
  const read = Math.round((current / last) * (EDGE_MAX - EDGE_MIN));
  const edges = {
    '--edge-left': paperEdge(EDGE_MIN + read, -1),
    '--edge-right': paperEdge(EDGE_MAX - read, 1),
  } as CSSProperties;

  const open = (to: { chapter: number; part: number }) => {
    setPlace(to);

    if (reportId && !openedChaptersRef.current.has(to.chapter)) {
      openedChaptersRef.current.add(to.chapter);
      track({
        kind: 'report_chapter_opened',
        props: { report_id: reportId, chapter: to.chapter, last_chapter: names.length - 1 },
      });
    }

    // 긴 장의 아래쪽에서 넘기면 새 장의 첫머리가 화면 위로 벗어나 있다
    if (bookRef.current && bookRef.current.getBoundingClientRect().top < 0) bookRef.current.scrollIntoView();
  };
  const openChapter = (index: number) => open({ chapter: index, part: 0 });

  const prev = { to: 'prev', disabled: current === 0, onClick: () => open(places[current - 1]) } as const;
  const next = { to: 'next', disabled: current === last, onClick: () => open(places[current + 1]) } as const;

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // Alt+← 같은 브라우저 단축키는 그대로 둔다
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    const turn = event.key === 'ArrowLeft' ? prev : event.key === 'ArrowRight' ? next : null;

    if (!turn || turn.disabled) return;

    event.preventDefault();
    turn.onClick();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);

    window.addEventListener('keydown', listener);

    return () => window.removeEventListener('keydown', listener);
  }, []);

  const scene = scenes[chapter - 1];

  return (
    <div
      ref={bookRef}
      className='mx-auto grid max-w-3xl scroll-mt-4 grid-cols-[minmax(0,1fr)_auto] items-start xl:max-w-none xl:grid-cols-[auto_auto_auto_auto] xl:justify-center'
    >
      <p aria-live='polite' className='sr-only'>
        {names[chapter]}
        {parts.length > 1 && `, ${parts.length}장 중 ${part + 1}번째`}
      </p>
      <div className={SIDE}>
        <TurnButton {...prev} />
      </div>

      {/* 책갈피가 책 밑에서 나온 것처럼 보이게 책을 위에 둔다 */}
      <div className='relative z-10 xl:book-frame'>
        <div
          className='drop-shadow-xl max-xl:rounded-sm max-xl:bg-white max-xl:[box-shadow:var(--edge-right)] xl:book-fit'
          style={edges}
        >
          {chapter === 0 && (
            <HighlightSpread
              title={title}
              info={info}
              summary={summary}
              scenes={scenes}
              history={history}
              onOpenScene={(index) => openChapter(index + 1)}
            />
          )}
          {scene && spread && (
            <SceneSpread
              key={`${scene.id}-${part}`}
              name={names[chapter]}
              scene={scene}
              spread={spread}
              history={history}
              page={page}
            />
          )}
          {chapter === names.length - 1 && spread && <ClosingSpread spread={spread} page={page} />}

          {/* 글 높이를 재는 자리. 너비는 한 면의 글 너비와 참고도 옆 설명의 너비다 */}
          <div ref={probeRef} aria-hidden className='invisible absolute top-0 left-0 h-0 overflow-hidden max-xl:hidden'>
            <p data-text-style='body' className={cn('w-117.5', TEXT_CLASS.body)} />
            <p data-text-style='note' className={cn('w-117.5', TEXT_CLASS.note)} />
            <p data-text-style='side' className={cn('w-44.5', TEXT_CLASS.note)} />
          </div>

          {/* 좁은 화면에는 책 양옆에 자리가 없어 화면 아래에 붙인다 */}
          <div className='sticky bottom-0 flex justify-between rounded-b-sm bg-white px-2.5 py-2 xl:hidden'>
            <TurnButton {...prev} />
            <TurnButton {...next} />
          </div>
        </div>
      </div>

      <BookTabs
        side='right'
        tabs={names.map((name) => ({ name }))}
        current={chapter}
        onSelect={openChapter}
        className='sticky top-4 mt-6 max-h-[min(100svh-2rem,28rem)] xl:mt-12 xl:max-h-[min(100svh-10rem,36rem)] xl:gap-4'
      />
      <div className={SIDE}>
        <TurnButton {...next} />
      </div>
    </div>
  );
}
