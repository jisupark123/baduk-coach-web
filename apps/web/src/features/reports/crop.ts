/** 판에서 잘라 보여 줄 정사각형 — 왼쪽 위 교차점과 한 변의 줄 수 */
export type BoardCrop = { y: number; x: number; lines: number };

type Point = { y: number; x: number };

// 점들의 둘레에 남기는 줄 수
const PADDING = 2;
// @dodagames/go 의 BoardMetrics — 판 끝에서 첫 줄까지가 한 칸(판 크기 ÷ 줄 수)의 0.7배다
const END_MARGIN = 0.7;

/** `points`가 모두 들어오는 정사각형. 최소 `minLines`줄이고, 판 전체와 별 차이가 없으면 null */
export function cropAround(points: readonly Point[], size: number, minLines: number): BoardCrop | null {
  if (points.length === 0) return null;

  const ys = points.map(({ y }) => y);
  const xs = points.map(({ x }) => x);
  const [top, bottom, left, right] = [Math.min(...ys), Math.max(...ys), Math.min(...xs), Math.max(...xs)];
  const lines = Math.max(minLines, bottom - top + 1 + PADDING * 2, right - left + 1 + PADDING * 2);

  if (lines > size - 3) return null;

  const start = (from: number, to: number) =>
    Math.min(Math.max(Math.round((from + to - lines + 1) / 2), 0), size - lines);

  return { y: start(top, bottom), x: start(left, right), lines };
}

/**
 * 자른 부분이 상자에 꽉 차도록 판 전체를 키우고 미는 값(상자 대비 %).
 * 줄과 줄의 한가운데를 자른다. 판의 끝에 닿은 쪽은 바깥 여백을 그만큼(반 칸)만 남긴다.
 */
export function cropStyle({ y, x, lines }: BoardCrop, size: number) {
  const margin = END_MARGIN / size;
  const gap = (1 - margin * 2) / (size - 1);
  const percent = (value: number) => `${(value / (lines * gap)) * 100}%`;
  const offset = (start: number) => percent(-(margin + (start - 0.5) * gap));

  return { width: percent(1), top: offset(y), left: offset(x) };
}
