import { type RefObject, useEffect, useState } from 'react';
import type { SequenceHistory } from '@dodagames/go';

import { variationCrop } from '@/app/reports/[id]/_components/BookBlocks';
import {
  type BookPage,
  type BookSpread,
  closingSpreads,
  layoutClosing,
  layoutScene,
  type MeasureText,
  sceneSpreads,
} from '@/features/reports/book';
import type { ReportContent } from '@/features/reports/content';

/** 장면마다의 펼친 면들과, 마지막에 총평의 펼친 면들 */
export type BookLayout = BookSpread[][];

function buildLayout(
  { scenes, summary, studyPlan }: ReportContent,
  history: SequenceHistory | null,
  measure: MeasureText,
): BookLayout {
  return [
    ...scenes.map(({ comment, variations }) =>
      sceneSpreads(
        layoutScene(
          comment,
          history
            ? variations.map((variation) => ({
                comment: variation.comment,
                cropped: variationCrop(history, variation).crop !== null,
              }))
            : [],
          measure,
        ),
      ),
    ),
    closingSpreads(layoutClosing(summary, studyPlan, measure)),
  ];
}

/** 면을 나누지 않은 한 장씩. 한 줄로 이어 읽는 좁은 화면에서 쓴다 */
export function continuousLayout({ scenes, summary, studyPlan }: ReportContent, hasGame: boolean): BookLayout {
  const text = (value: string): BookPage => (value.trim() ? [{ kind: 'text', text: value, style: 'body' }] : []);

  return [
    ...scenes.map(({ comment, variations }): BookSpread[] => [
      {
        left: 'board',
        right: [
          ...text(comment),
          ...(hasGame
            ? variations.map((variation, index) => ({
                kind: 'variation' as const,
                index,
                comment: variation.comment,
              }))
            : []),
        ],
      },
    ]),
    [
      {
        left: [{ kind: 'heading', text: '총평' }, ...text(summary)],
        right: [{ kind: 'heading', text: '이렇게 공부해 보세요' }, ...text(studyPlan), { kind: 'cta' }],
      },
    ],
  ];
}

/**
 * 책의 면을 나눈다. 글 높이는 `probeRef` 안의 `data-text-style` 문단에 글을 넣어 재고, 글꼴이 늦게 오면 다시 잰다.
 * 재기 전이거나 `enabled`가 아니면 null
 */
export function useBookLayout(
  probeRef: RefObject<HTMLElement | null>,
  content: ReportContent,
  history: SequenceHistory | null,
  enabled: boolean,
): BookLayout | null {
  const [layout, setLayout] = useState<BookLayout | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let active = true;

    const update = () => {
      const probe = probeRef.current;

      if (!active || !probe) return;

      // 책의 길이는 rem 이라 브라우저 글자 크기 설정을 따라 커진다. 기준인 16px 로 되돌려 잰다
      const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
      const measure: MeasureText = (text, style) => {
        const target = probe.querySelector<HTMLElement>(`[data-text-style=${style}]`);

        if (!target) return 0;

        target.textContent = text;

        return target.offsetHeight / scale;
      };

      setLayout(buildLayout(content, history, measure));
      for (const target of probe.children) target.textContent = '';
    };

    void document.fonts.ready.then(update);
    document.fonts.addEventListener('loadingdone', update);

    return () => {
      active = false;
      document.fonts.removeEventListener('loadingdone', update);
    };
  }, [probeRef, content, history, enabled]);

  return enabled ? layout : null;
}
