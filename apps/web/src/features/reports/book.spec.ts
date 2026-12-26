import { describe, expect, it } from 'vitest';

import {
  type BookBlock,
  type BookPage,
  layoutClosing,
  layoutScene,
  type MeasureText,
  PAGE_HEIGHT,
} from '@/features/reports/book';

// 한 줄에 본문은 25자, 참고도 옆은 10자가 들어가는 글꼴
const measure: MeasureText = (text, style) =>
  text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / (style === 'side' ? 10 : 25))), 0) *
  (style === 'body' ? 32 : 28);

const texts = (pages: BookPage[]) =>
  pages.flat().flatMap((block: BookBlock) => {
    if (block.kind === 'text') return [block.text];

    return block.kind === 'variation' && block.comment ? [block.comment] : [];
  });
const squash = (text: string) => text.replace(/\s/g, '');

describe('layoutScene', () => {
  it('참고도 옆에 다 들어가지 않는 설명도 글을 잃지 않는다', () => {
    const comment = '이 수가 급한 자리였어요. '.repeat(80);
    const pages = layoutScene('', [{ comment, cropped: true }], measure);

    expect(squash(texts(pages).join(''))).toBe(squash(comment));
  });
});

describe('layoutClosing', () => {
  it.each([
    ['문장이 이어지는 한 문단', '여기서는 끊는 수가 좋았어요. '.repeat(300)],
    ['마침표 없는 글', '여기서는 끊는 수가 '.repeat(300)],
    ['띄어쓰기도 없는 글', '😀가'.repeat(1500)],
  ])('%s도 면을 넘치지 않게 나누고 글을 잃지 않는다', (_, summary) => {
    const pages = layoutClosing(summary, '공부', measure).slice(0, -1);

    expect(squash(texts(pages).join(''))).toBe(squash(summary));
    for (const text of texts(pages)) {
      expect(measure(text, 'body')).toBeLessThanOrEqual(PAGE_HEIGHT);
      expect(text.isWellFormed()).toBe(true);
    }
  });
});
