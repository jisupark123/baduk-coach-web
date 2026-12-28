import { describe, expect, it } from 'vitest';

import {
  EMPTY_CONTENT,
  isSameInput,
  isSceneIncomplete,
  LIMITS,
  missingForPublish,
  parseReportContent,
  previewScene,
  type ReportContent,
} from '@/features/reports/content';

const FULL: ReportContent = {
  scenes: [
    {
      id: 's1',
      moveNumber: 3,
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

  it('빈 본문은 장면 · 총평 · 공부 방향 세 가지가 모자라다', () => {
    expect(missingForPublish(EMPTY_CONTENT)).toHaveLength(3);
  });

  it('공백만 있는 설명과 수가 없는 참고도를 잡는다', () => {
    const content = parseReportContent(
      withScene({ comment: ' ', variations: [{ id: 'v', fromMove: 0, moves: [], comment: '' }] }),
    )!;

    expect(missingForPublish(content)).toHaveLength(2);
  });
});

describe('isSceneIncomplete', () => {
  const [scene] = FULL.scenes;

  it('설명이 비었거나 수가 없는 참고도가 있으면 덜 채운 장면이다', () => {
    expect(isSceneIncomplete(scene)).toBe(false);
    expect(isSceneIncomplete({ ...scene, variations: [] })).toBe(false);
    expect(isSceneIncomplete({ ...scene, comment: ' ' })).toBe(true);
    expect(isSceneIncomplete({ ...scene, variations: [{ ...scene.variations[0], moves: [] }] })).toBe(true);
  });
});

describe('previewScene', () => {
  const [scene] = FULL.scenes;

  it('참고도가 있는 첫 장면을 고르고 참고도는 하나만 남긴다', () => {
    const plain = { ...scene, id: 's0', variations: [] };
    const rich = { ...scene, variations: [scene.variations[0], { ...scene.variations[0], id: 'v2' }] };

    expect(previewScene({ ...FULL, scenes: [plain, rich] })).toEqual(scene);
    expect(previewScene({ ...FULL, scenes: [plain] })).toEqual(plain);
  });

  it('장면이 없으면 null 이다', () => {
    expect(previewScene(EMPTY_CONTENT)).toBeNull();
  });
});

describe('isSameInput', () => {
  const input = { title: '제목', playerBlack: '', playerWhite: '', result: '', content: FULL };

  it('키 순서와 제목의 앞뒤 공백은 보지 않는다', () => {
    const { studyPlan, summary, scenes } = FULL;

    expect(isSameInput(input, { ...input, title: ' 제목 ', content: { studyPlan, summary, scenes } })).toBe(true);
  });

  it('제목이나 본문이 바뀌면 다르다', () => {
    expect(isSameInput(input, { ...input, title: '다른 제목' })).toBe(false);
    expect(isSameInput(input, { ...input, content: withScene({ comment: '고친 설명' }) })).toBe(false);
  });
});
