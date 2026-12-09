import type { StoneColorProfile, StoneStyleConfig } from '@dodagames/go';

/** 돌 기본 테두리 두께 — 돌 지름 대비 비율 */
export const STONE_BORDER_WIDTH_RATIO = 0.06;

/**
 * 마지막 수 마커 — 돌 중심에서 우하단으로 뻗은, 모서리가 둥근 삼각형.
 * 흑 · 백이 색만 다르고 크기 · 둥글기는 같아야 한 판에서 같은 표식으로 읽힌다.
 */
const CURRENT_MOVE_MARK = { markSizeRatio: 0.38, cornerRadiusRatio: 0.13 } as const;

/**
 * 플랫 돌 프로필 (쿨 그레이).
 *
 * 단색 + 실선 테두리로 그린다. 웹 렌더러(`StoneLayer`)는 `shadow` 를 그리지 않으므로 넣지 않는다.
 */
const COOL_GRAY_BLACK: StoneColorProfile = {
  name: 'Cool Gray Black',
  // 그라데이션은 렌더러가 축 길이를 돌 지름으로 잡아 가장자리가 끝 색 그대로 칠해진다 — 나무 판 위에서 흑돌이 밝아 보여 단색으로 둔다
  stoneStyle: {
    type: 'color',
    color: '#18181B',
    border: { type: 'solid', color: '#09090B', widthRatio: STONE_BORDER_WIDTH_RATIO },
  },
  stonePreviewStyle: { type: 'color', color: 'rgba(24, 24, 27, 0.5)' },
  currentMoveMark: { color: '#FFFFFF', ...CURRENT_MOVE_MARK },
  // 번호는 착수자 색 테두리보다 한 톤 낮춰 테두리가 먼저 읽히게 한다 (놓아보기의 SequenceNumberLayer 가 쓴다)
  sequenceNumberColor: '#E4E4E7',
};

const COOL_GRAY_WHITE: StoneColorProfile = {
  name: 'Cool Gray White',
  stoneStyle: {
    type: 'color',
    color: '#FFFFFF',
    border: { type: 'solid', color: '#D1D5DC', widthRatio: STONE_BORDER_WIDTH_RATIO },
  },
  stonePreviewStyle: { type: 'color', color: 'rgba(255, 255, 255, 0.6)' },
  // 백돌 위에서도 작은 판에서 또렷하도록 진한 파랑(blue-600)을 쓴다
  currentMoveMark: { color: '#2563EB', ...CURRENT_MOVE_MARK },
  sequenceNumberColor: '#3F3F46',
};

/**
 * 복기실 반상의 돌 스타일.
 *
 * 모듈 상수로 둔다 — 렌더마다 새 객체를 만들면 판 렌더러가 매번 다른 스타일로 받는다.
 */
export const COOL_GRAY_STONE_STYLE: StoneStyleConfig = { BLACK: COOL_GRAY_BLACK, WHITE: COOL_GRAY_WHITE };
