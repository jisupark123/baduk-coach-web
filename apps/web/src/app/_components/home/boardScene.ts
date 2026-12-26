import type { GoBoardFigureProps, VariationStone } from '@/app/_components/home/GoBoardFigure';

/**
 * SGF → 홈 그림의 값. 바둑 엔진(@dodagames/go)은 불러올 때 React 의 createContext 를 실행해
 * 서버 컴포넌트에서 쓸 수 없으므로, 그림에 필요한 돌과 수순만 여기서 직접 읽는다.
 */

export type BoardScene = Omit<GoBoardFigureProps, 'isMuted'>;

type SceneSource = Omit<BoardScene, 'black' | 'white' | 'variations'> & {
  sgf: string;
  /** 이 수부터 순서가 적힌 변화도로 그린다. 없으면 모든 수를 놓여 있는 돌로 그린다 */
  variationFrom?: number;
  /** 변화도의 첫 수를 둔 사람. 이후 번갈아 둔다 */
  variationBy?: VariationStone['by'];
};

type Color = VariationStone['stone'];
/** `move` 는 몇 번째 수인지. 초기 배치는 0 */
type PlacedStone = { x: number; y: number; color: Color; move: number };
type Stones = Map<string, PlacedStone>;

// 속성 하나(`AB[dd][cd]`) 또는 갈래의 끝. 값 안의 `\]` 는 닫는 괄호가 아니다
const TOKEN = /([A-Z]+)((?:\s*\[(?:\\[\s\S]|[^\]\\])*\])+)|\)/g;
const VALUE = /\[((?:\\[\s\S]|[^\]\\])*)\]/g;

const keyOf = (x: number, y: number) => `${x}-${y}`;

function parsePoint(value: string, size: number) {
  const x = value.charCodeAt(0) - 97;
  const y = value.charCodeAt(1) - 97;

  if (!/^[a-z]{2}$/.test(value) || x >= size || y >= size) throw new Error(`SGF 좌표를 읽을 수 없습니다: [${value}]`);

  return { x, y };
}

/** 한 점(`dd`) 또는 네모 범위(`aa:cc`)를 점 목록으로 편다 */
function parsePoints(value: string, size: number) {
  const [from, to = from] = value.split(':').map((point) => parsePoint(point, size));
  const points = [];

  for (let { y } = from; y <= to.y; y++) {
    for (let { x } = from; x <= to.x; x++) points.push({ x, y });
  }

  return points;
}

const neighborsOf = (stones: Stones, { x, y }: PlacedStone) =>
  [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ].map(([nx, ny]) => ({ x: nx, y: ny, stone: stones.get(keyOf(nx, ny)) }));

/** 활로가 없으면 이어진 돌을 모두 들어낸다 */
function removeIfCaptured(stones: Stones, start: PlacedStone, size: number) {
  const group = new Set([start]);

  for (const stone of group) {
    for (const { x, y, stone: next } of neighborsOf(stones, stone)) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      if (!next) return;
      if (next.color === start.color) group.add(next);
    }
  }

  group.forEach(({ x, y }) => stones.delete(keyOf(x, y)));
}

/** 첫 갈래를 끝까지 둔 판 */
function readSgf(sgf: string) {
  const stones: Stones = new Map();
  let size = 19;
  let moveCount = 0;

  for (const [token, name, rawValues] of sgf.matchAll(TOKEN)) {
    if (token === ')') break;

    const values = [...rawValues.matchAll(VALUE)].map(([, value]) => value.trim());

    if (name === 'SZ') size = Number(values[0]);

    if (name === 'AB' || name === 'AW' || name === 'AE') {
      for (const { x, y } of values.flatMap((value) => parsePoints(value, size))) {
        if (name === 'AE') stones.delete(keyOf(x, y));
        else stones.set(keyOf(x, y), { x, y, color: name === 'AB' ? 'black' : 'white', move: 0 });
      }
    }

    if (name === 'B' || name === 'W') {
      moveCount++;

      // 한 수 쉼
      if (values[0] === '' || (values[0] === 'tt' && size <= 19)) continue;

      const { x, y } = parsePoint(values[0], size);

      if (stones.has(keyOf(x, y))) throw new Error(`이미 돌이 있는 자리입니다: ${moveCount}수 [${values[0]}]`);

      const played: PlacedStone = { x, y, color: name === 'B' ? 'black' : 'white', move: moveCount };

      stones.set(keyOf(x, y), played);

      for (const { stone } of neighborsOf(stones, played)) {
        // 앞에서 이미 들어낸 돌은 건너뛴다
        if (stone && stone.color !== played.color && stones.has(keyOf(stone.x, stone.y))) {
          removeIfCaptured(stones, stone, size);
        }
      }
    }
  }

  if (stones.size === 0) throw new Error('SGF 에 돌이 없습니다');

  return { stones: [...stones.values()], moveCount };
}

/** SGF 의 마지막 판을 홈 그림의 값으로 바꾼다. 따낸 돌은 빠진다. SGF 를 읽지 못하면 에러를 던진다 */
export function scene({ sgf, variationFrom, variationBy = 'teacher', ...figure }: SceneSource): BoardScene {
  const { stones, moveCount } = readSgf(sgf);

  if (variationFrom !== undefined && (variationFrom < 1 || variationFrom > moveCount)) {
    throw new Error(`variationFrom 은 1 ~ ${moveCount} 사이여야 합니다: ${variationFrom} (${figure.label})`);
  }

  const start = variationFrom ?? moveCount + 1;
  const other = variationBy === 'teacher' ? 'student' : 'teacher';
  const placedOf = (color: Color) =>
    stones.filter((stone) => stone.color === color && stone.move < start).map(({ x, y }) => [x, y] as const);

  return {
    ...figure,
    black: placedOf('black'),
    white: placedOf('white'),
    variations: stones
      .filter(({ move }) => move >= start)
      .sort((a, b) => a.move - b.move)
      .map(({ x, y, color, move }) => ({
        at: [x, y],
        stone: color,
        by: (move - start) % 2 === 0 ? variationBy : other,
        order: move - start + 1,
      })),
  };
}
