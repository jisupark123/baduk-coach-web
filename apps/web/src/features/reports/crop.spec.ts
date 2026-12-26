import { describe, expect, it } from 'vitest';

import { cropAround } from '@/features/reports/crop';

describe('cropAround', () => {
  it('점을 가운데에 두고 최소 줄 수만큼 자른다', () => {
    expect(cropAround([{ y: 9, x: 9 }], 19, 11)).toEqual({ y: 4, x: 4, lines: 11 });
  });

  it('판 밖으로 나가지 않는다', () => {
    expect(cropAround([{ y: 0, x: 18 }], 19, 11)).toEqual({ y: 0, x: 8, lines: 11 });
  });

  it('점이 퍼져 있으면 둘레를 남기고 넓힌다', () => {
    expect(
      cropAround(
        [
          { y: 3, x: 3 },
          { y: 5, x: 12 },
        ],
        19,
        11,
      ),
    ).toEqual({ y: 0, x: 1, lines: 14 });
  });

  it('점이 없거나, 작은 판이거나, 거의 전체면 자르지 않는다', () => {
    expect(cropAround([], 19, 11)).toBeNull();
    expect(cropAround([{ y: 4, x: 4 }], 9, 11)).toBeNull();
    expect(
      cropAround(
        [
          { y: 2, x: 2 },
          { y: 16, x: 16 },
        ],
        19,
        11,
      ),
    ).toBeNull();
  });
});
