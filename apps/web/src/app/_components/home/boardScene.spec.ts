import { standardRuleGameSgfFormatter, Stone } from '@dodagames/go';
import { describe, expect, it } from 'vitest';

import { scene } from '@/app/_components/home/boardScene';

const FIGURE = { cols: 9, rows: 7, label: '바둑판' };

describe('scene', () => {
  it('초기 배치는 놓인 돌로, variationFrom 부터는 번갈아 둔 변화도로 바꾼다', () => {
    const result = scene({
      ...FIGURE,
      sgf: '(;SZ[19]AB[dd]AW[cc];B[aa];W[ff];B[ef])',
      variationFrom: 2,
      variationBy: 'student',
    });

    expect(result.black).toEqual(
      expect.arrayContaining([
        [0, 0],
        [3, 3],
      ]),
    );
    expect(result.black).toHaveLength(2);
    expect(result.white).toEqual([[2, 2]]);
    expect(result.variations).toEqual([
      { at: [5, 5], stone: 'white', by: 'student', order: 1 },
      { at: [4, 5], stone: 'black', by: 'teacher', order: 2 },
    ]);
  });

  it('variationFrom 이 없으면 모든 수를 놓인 돌로 그린다', () => {
    const result = scene({ ...FIGURE, sgf: '(;SZ[19];B[fe];W[ff])' });

    expect(result.black).toEqual([[5, 4]]);
    expect(result.white).toEqual([[5, 5]]);
    expect(result.variations).toEqual([]);
  });

  it('따낸 돌은 그리지 않는다', () => {
    const result = scene({ ...FIGURE, sgf: '(;SZ[19]AB[ba]AW[aa];B[ab])', variationFrom: 1 });

    expect(result.white).toEqual([]);
    expect(result.variations).toEqual([{ at: [0, 1], stone: 'black', by: 'teacher', order: 1 }]);
  });

  it('수순에 없는 variationFrom 은 에러를 던진다', () => {
    expect(() => scene({ ...FIGURE, sgf: '(;SZ[19];B[fe])', variationFrom: 2 })).toThrow('variationFrom');
  });

  it('첫 갈래만 읽고, 주석 안의 괄호에 속지 않는다', () => {
    const result = scene({ ...FIGURE, sgf: '(;SZ[19]C[메모 (1\\]) B[zz\\]](;B[fe])(;B[aa]))' });

    expect(result.black).toEqual([[5, 4]]);
  });

  it('수순 중간에 더하거나 지운 돌과 네모 범위를 읽는다', () => {
    const result = scene({ ...FIGURE, sgf: '(;SZ[19]AB[aa:ba];W[dd];AE[aa]AW[cc])' });

    expect(result.black).toEqual([[1, 0]]);
    expect(result.white).toEqual([
      [3, 3],
      [2, 2],
    ]);
  });

  it('잘못된 좌표와 돌이 있는 자리에 둔 수는 에러를 던진다', () => {
    expect(() => scene({ ...FIGURE, sgf: '(;SZ[9];B[zz])' })).toThrow('좌표');
    expect(() => scene({ ...FIGURE, sgf: '(;SZ[9];B[aa];W[aa])' })).toThrow('이미');
  });

  it('여러 무리를 따내는 수순의 마지막 판이 바둑 엔진과 같다', () => {
    // 백 두 무리를 한 수로 따낸 뒤, 흑이 다시 그 자리에 둔다
    const sgf = '(;SZ[9]AB[ba][ab][bc][cc][ea][db][dc]AW[bb][cb][da];W[];B[ca];W[];B[bb])';
    const { lastBoard } = standardRuleGameSgfFormatter.parse(sgf).history;
    const result = scene({ ...FIGURE, sgf });
    const sorted = (points: readonly (readonly [number, number])[] = []) => points.map(String).sort();
    const engine = (stone: Stone) =>
      lastBoard
        .toMoves()
        .filter((move) => move.stone === stone)
        .map(({ x, y }) => `${x},${y}`)
        .sort();

    expect(sorted(result.black)).toEqual(engine(Stone.BLACK));
    expect(sorted(result.white)).toEqual(engine(Stone.WHITE));
    expect(result.white).toEqual([]);
  });
});
