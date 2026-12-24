import { describe, expect, it } from 'vitest';

import {
  EMPTY_CONTENT,
  LIMITS,
  missingForPublish,
  parseReportContent,
  type ReportContent,
} from '@/features/reports/content';

const FULL: ReportContent = {
  scenes: [
    {
      id: 's1',
      moveNumber: 3,
      title: '끊긴 장면',
      comment: '설명',
      variations: [{ id: 'v1', fromMove: 2, moves: [{ y: 2, x: 3, stone: 'BLACK' }], comment: '' }],
    },
  ],
  summary: '총평',
  studyPlan: '공부 방향',
};

const withScene = (patch: object) => ({ ...FULL, scenes: [{ ...FULL.scenes[0], ...patch }] });

describe('parseReportContent', () => {
  it('맞는 모양은 그대로 읽는다', () => {
    expect(parseReportContent(FULL)).toEqual(FULL);
    expect(parseReportContent(EMPTY_CONTENT)).toEqual(EMPTY_CONTENT);
  });

  it('모르는 키는 버린다', () => {
    expect(parseReportContent({ ...withScene({ extra: 1 }), extra: 1 })).toEqual(FULL);
  });

  it.each([
    ['null', null],
    ['배열', []],
    ['총평 없음', { scenes: [], studyPlan: '' }],
    ['장면이 배열이 아님', { ...FULL, scenes: {} }],
    ['수 번호가 소수', withScene({ moveNumber: 1.5 })],
    ['긴 설명', withScene({ comment: 'a'.repeat(LIMITS.comment + 1) })],
    [
      '판 밖의 수',
      withScene({ variations: [{ id: 'v', fromMove: 0, moves: [{ y: 19, x: 0, stone: 'BLACK' }], comment: '' }] }),
    ],
    [
      '모르는 돌',
      withScene({ variations: [{ id: 'v', fromMove: 0, moves: [{ y: 1, x: 0, stone: 'RED' }], comment: '' }] }),
    ],
  ])('%s 은 받지 않는다', (_, value) => {
    expect(parseReportContent(value)).toBeNull();
  });
});

describe('missingForPublish', () => {
  it('다 채우면 비어 있다', () => {
    expect(missingForPublish(FULL)).toEqual([]);
  });

  it('빈 본문은 장면 · 총평 · 공부 방향이 필요하다', () => {
    expect(missingForPublish(EMPTY_CONTENT)).toEqual(['중요한 장면', '총평', '공부 방향']);
  });

  it('공백만 있는 설명과 수가 없는 참고도를 잡는다', () => {
    const content = parseReportContent(
      withScene({ comment: ' ', variations: [{ id: 'v', fromMove: 0, moves: [], comment: '' }] }),
    )!;

    expect(missingForPublish(content)).toEqual(['장면 설명', '참고도의 수순']);
  });
});
