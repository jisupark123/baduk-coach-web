/**
 * 리포트를 크기가 고정된 책의 면으로 나눈다. 넘치는 글과 참고도는 다음 면으로 넘긴다.
 * 길이는 모두 줄이지 않은 책 기준의 px 이고, 화면의 클래스(Spread·BookBlocks)와 같은 값이어야 한다.
 */

/** 한 면에서 여백과 쪽 번호 줄을 뺀 글 자리의 높이 */
export const PAGE_HEIGHT = 584;

const SIDE_BOARD = 272;
const FULL_BOARD = 384;
// 참고도 이름 한 줄과 그 아래 간격
const NAME = 32;
const HEADING = 42;
const CTA = 48;

/** 글의 모양 — 본문, 참고도 아래로 이어지는 설명, 참고도 옆의 좁은 설명 */
export type TextStyle = 'body' | 'note' | 'side';
/** 글이 그 모양에서 차지하는 높이 */
export type MeasureText = (text: string, style: TextStyle) => number;

export type BookBlock =
  | { kind: 'text'; text: string; style: 'body' | 'note' }
  | { kind: 'variation'; index: number; comment: string }
  | { kind: 'heading'; text: string }
  | { kind: 'cta' };

export type BookPage = BookBlock[];

export type BlockGap = 'none' | 'note' | 'heading' | 'variation' | 'divider' | 'cta';

const GAPS: Record<BlockGap, number> = { none: 0, note: 12, heading: 20, variation: 32, divider: 57, cta: 69 };

/** 같은 면의 바로 앞 블록과 벌리는 간격 */
export function gapBefore(previous: BookBlock | undefined, block: BookBlock): BlockGap {
  if (!previous) return 'none';
  if (block.kind === 'cta') return 'cta';
  if (block.kind === 'text') return block.style === 'note' ? 'note' : 'heading';

  return previous.kind === 'text' && previous.style === 'body' ? 'divider' : 'variation';
}

const PARAGRAPH = /\n+/g;
const SENTENCE = /[.!?…。]+["'”’)]*\s+/g;
const WORD = /\s+/g;
const CHARACTER = /[\s\S]/gu;

/** `text`를 `breaks`에서만 끊을 때 `fits`를 만족하는 가장 긴 앞부분의 길이. 없으면 0 */
function longestCut(text: string, breaks: RegExp, fits: (part: string) => boolean): number {
  const cuts = [...text.matchAll(breaks)].map((match) => match.index + match[0].length);

  if (cuts.at(-1) !== text.length) cuts.push(text.length);

  let low = 0;
  let high = cuts.length;

  while (low < high) {
    const middle = (low + high) >> 1;

    if (fits(text.slice(0, cuts[middle]).trimEnd())) low = middle + 1;
    else high = middle;
  }

  return low > 0 ? cuts[low - 1] : 0;
}

type FixedItem = { block: BookBlock; height: number };
type FlowItem = FixedItem | Extract<BookBlock, { kind: 'text' }>;

function flow(items: FlowItem[], measure: MeasureText): BookPage[] {
  const pages: BookPage[] = [[]];
  let used = 0;

  const turn = () => {
    pages.push([]);
    used = 0;
  };
  const room = (block: BookBlock) => PAGE_HEIGHT - used - GAPS[gapBefore(pages.at(-1)?.at(-1), block)];
  const put = (block: BookBlock, height: number) => {
    used = PAGE_HEIGHT - room(block) + height;
    pages.at(-1)?.push(block);
  };

  for (const item of items) {
    if ('block' in item) {
      if (used > 0 && item.height > room(item.block)) turn();
      put(item.block, item.height);
      continue;
    }

    let rest = item.text.trim();

    while (rest) {
      const space = room(item);
      const fits = (part: string) => measure(part, item.style) <= space;
      const [paragraph] = rest.split(PARAGRAPH, 1);
      let cut = longestCut(rest, PARAGRAPH, fits);

      // 문단은 되도록 나누지 않고 다음 면으로 보낸다. 한 면보다 길거나, 자리가 넉넉히 남거나, 참고도의 설명이면 문장에서 나눈다
      const split = item.style === 'note' || space > PAGE_HEIGHT / 2 || measure(paragraph, item.style) > PAGE_HEIGHT;

      if (cut === 0 && split) cut = longestCut(rest, SENTENCE, fits);
      if (cut === 0 && space > PAGE_HEIGHT / 2) {
        cut = longestCut(rest, WORD, fits) || longestCut(rest, CHARACTER, fits) || rest.length;
      }

      if (cut > 0) {
        const block = { ...item, text: rest.slice(0, cut).trim() };

        put(block, measure(block.text, block.style));
        rest = rest.slice(cut).trim();
      }

      if (rest) turn();
    }
  }

  return pages;
}

/** 참고도 — `cropped`면 판 일부를 설명 옆에 놓고, 아니면 판 전체를 크게 두고 설명을 아래에 쓴다 */
export type VariationShape = { comment: string; cropped: boolean };

/** 장면의 설명과 참고도를 면으로 나눈다 */
export function layoutScene(comment: string, variations: VariationShape[], measure: MeasureText): BookPage[] {
  const items = variations.flatMap(({ comment: text, cropped }, index): FlowItem[] => {
    const whole = text.trim();
    const fits = (part: string) => measure(part, 'side') <= SIDE_BOARD - NAME;
    const cut = cropped ? longestCut(whole, SENTENCE, fits) || longestCut(whole, WORD, fits) : 0;

    return [
      {
        block: { kind: 'variation', index, comment: whole.slice(0, cut).trim() },
        height: cropped ? SIDE_BOARD : FULL_BOARD + 20 + NAME,
      },
      { kind: 'text', text: whole.slice(cut), style: 'note' },
    ];
  });

  return flow([{ kind: 'text', text: comment, style: 'body' }, ...items], measure);
}

/** 총평과 공부 방향을 면으로 나눈다. 공부 방향은 새 면에서 시작한다 */
export function layoutClosing(summary: string, studyPlan: string, measure: MeasureText): BookPage[] {
  const section = (heading: string, text: string): FlowItem[] => [
    { block: { kind: 'heading', text: heading }, height: HEADING },
    { kind: 'text', text, style: 'body' },
  ];

  return [
    ...flow(section('총평', summary), measure),
    ...flow([...section('이렇게 공부해 보세요', studyPlan), { block: { kind: 'cta' }, height: CTA }], measure),
  ];
}

/** 펼친 두 면. 장면에서 `left`가 'board'면 왼쪽에 실전의 판을 놓는다 */
export type BookSpread = { left: BookPage | 'board'; right: BookPage };

/** 면을 왼쪽부터 둘씩 펼친다. 끝에 한 면만 남으면 오른쪽을 비운다 */
function pairPages(pages: BookPage[]): BookSpread[] {
  return Array.from({ length: Math.ceil(pages.length / 2) }, (_, index) => ({
    left: pages[index * 2],
    right: pages[index * 2 + 1] ?? [],
  }));
}

/** 장면의 면을 펼친다. 실전의 판은 첫 장의 왼쪽에만 놓고, 넘친 면은 다음 장의 왼쪽부터 채운다 */
export function sceneSpreads([first = [], ...rest]: BookPage[]): BookSpread[] {
  return [{ left: 'board', right: first }, ...pairPages(rest)];
}

export function closingSpreads(pages: BookPage[]): BookSpread[] {
  return pairPages(pages);
}
