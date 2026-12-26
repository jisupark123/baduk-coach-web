import { describe, expect, it } from 'vitest';

import {
  type BookBlock,
  type BookPage,
  closingSpreads,
  layoutClosing,
  layoutScene,
  type MeasureText,
  PAGE_HEIGHT,
  sceneSpreads,
} from '@/features/reports/book';

// 한 줄에 본문은 25자, 참고도 옆은 10자가 들어가는 글꼴
const measure: MeasureText = (text, style) =>
  text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / (style === 'side' ? 10 : 25))), 0) *
  (style === 'body' ? 32 : 28);

const kinds = (pages: BookPage[]) => pages.map((page) => page.map(({ kind }) => kind));
const texts = (pages: BookPage[]) =>
  pages.flat().flatMap((block: BookBlock) => {
    if (block.kind === 'text') return [block.text];

    return block.kind === 'variation' && block.comment ? [block.comment] : [];
  });
const squash = (text: string) => text.replace(/\s/g, '');

describe('layoutScene', () => {
  it('짧은 설명과 참고도 하나는 한 면에 넣는다', () => {
    expect(kinds(layoutScene('짧은 설명', [{ comment: '참고', cropped: true }], measure))).toEqual([
      ['text', 'variation'],
    ]);
  });

  it('넘치는 참고도는 다음 면으로 넘기고 자른 판은 한 면에 둘씩 넣는다', () => {
    const variations = Array.from({ length: 5 }, () => ({ comment: '참고', cropped: true }));

    expect(layoutScene('짧은 설명', variations, measure).map((page) => page.length)).toEqual([2, 2, 2]);
  });

  it('판 전체를 보여 주는 참고도는 한 면에 하나만 넣는다', () => {
    const variations = Array.from({ length: 2 }, () => ({ comment: '참고', cropped: false }));

    expect(kinds(layoutScene('짧은 설명', variations, measure))).toEqual([
      ['text', 'variation', 'text'],
      ['variation', 'text'],
    ]);
  });

  it('참고도 옆에 다 들어가지 않는 설명은 아래로 잇고 글을 잃지 않는다', () => {
    const comment = '이 수가 급한 자리였어요. '.repeat(80);
    const pages = layoutScene('', [{ comment, cropped: true }], measure);

    expect(pages[0][0].kind).toBe('variation');
    expect(pages.length).toBeGreaterThan(1);
    expect(squash(texts(pages).join(''))).toBe(squash(comment));
  });
});

describe('layoutClosing', () => {
  it('짧으면 총평과 공부 방향이 한 면씩이다', () => {
    expect(kinds(layoutClosing('총평', '공부', measure))).toEqual([
      ['heading', 'text'],
      ['heading', 'text', 'cta'],
    ]);
  });

  it('문단은 나누지 않고 다음 면으로 보낸다', () => {
    const paragraph = '가'.repeat(25 * 7);
    const pages = layoutClosing([paragraph, paragraph, paragraph].join('\n\n'), '공부', measure);

    expect(texts(pages.slice(0, 2))).toEqual([`${paragraph}\n\n${paragraph}`, paragraph]);
  });

  it.each([
    ['문장이 이어지는 한 문단', '여기서는 끊는 수가 좋았어요. '.repeat(300)],
    ['마침표 없는 글', '여기서는 끊는 수가 '.repeat(300)],
    ['띄어쓰기도 없는 글', '😀가'.repeat(1500)],
  ])('%s도 면을 넘치지 않게 나누고 글을 잃지 않는다', (_, summary) => {
    const pages = layoutClosing(summary, '공부', measure).slice(0, -1);

    expect(squash(texts(pages).join(''))).toBe(squash(summary));
    expect(pages.length).toBeGreaterThan(1);
    for (const text of texts(pages)) {
      expect(measure(text, 'body')).toBeLessThanOrEqual(PAGE_HEIGHT);
      expect(text.isWellFormed()).toBe(true);
    }
  });
});

describe('펼친 면', () => {
  const page = (text: string): BookPage => [{ kind: 'heading', text }];

  it('장면의 판은 첫 장에만 놓고, 넘친 면은 왼쪽부터 채우며 남는 오른쪽 면은 비운다', () => {
    expect(sceneSpreads([page('1'), page('2'), page('3'), page('4')])).toEqual([
      { left: 'board', right: page('1') },
      { left: page('2'), right: page('3') },
      { left: page('4'), right: [] },
    ]);
  });

  it('총평은 남는 오른쪽 면을 비운다', () => {
    expect(closingSpreads([page('1'), page('2'), page('3')])).toEqual([
      { left: page('1'), right: page('2') },
      { left: page('3'), right: [] },
    ]);
  });
});
