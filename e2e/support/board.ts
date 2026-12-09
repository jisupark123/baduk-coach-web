import { expect, type Page } from '@playwright/test';

/**
 * 반상 위 교차점을 누른다. 반상은 canvas 라 교차점마다 요소가 없다 — `@dodagames/go`의 CanvasBoard 와 같은 식으로 자리를 계산한다.
 * 판 가장자리 여백은 `판 폭 × 0.7 / 줄 수`, 교차점 간격은 남은 폭을 `줄 수 - 1`로 나눈 값이다(라이브러리 내부 상수 0.7).
 * `column`·`row`는 왼쪽 위가 0, 0 이다. 눌린 자리는 가장 가까운 교차점으로 반올림되므로 테두리 몇 px 의 차이는 문제 되지 않는다.
 */
export async function clickPoint(page: Page, column: number, row: number, size: number) {
  const canvas = page.getByTestId('board-stage').locator('canvas');
  const box = await canvas.boundingBox();

  if (!box) throw new Error('반상 canvas 가 화면에 없습니다');

  const margin = (box.width * 0.7) / size;
  const gap = (box.width - 2 * margin) / (size - 1);

  await canvas.click({ position: { x: margin + column * gap, y: margin + row * gap } });
}

/**
 * 수순 표시("현재 / 전체")를 기다린다. 판에 돌이 놓였는지는 canvas 를 읽지 않고 이 표시로 판정한다.
 * 놓아보기 중에는 같은 자리에 참고도 수순이 나온다.
 */
export async function expectSequence(page: Page, current: number, total: number) {
  await expect(page.getByTestId('sequence-counter')).toHaveText(`${current}/${total}`);
}

export type SequenceButton = '처음으로' | '한 수 뒤로' | '한 수 앞으로' | '마지막으로';

/** 수순 이동 버튼을 누른다 */
export async function moveSequence(page: Page, button: SequenceButton) {
  await page.getByRole('button', { name: button, exact: true }).click();
}

export type BoardModeBadge = '놓아보기 중' | '보기 전용';

/** 반상 위에 뜨는 모드 배지(BoardStage.tsx) */
export function boardModeBadge(page: Page, label: BoardModeBadge) {
  return page.getByTestId('board-stage').getByText(label);
}

/** 놓아보기 버튼. 켜져 있으면 이름이 끄기 안내로 바뀐다(BoardModeTools.tsx) — `켜기`는 꺼진 버튼, `끄기`는 켜진 버튼이다 */
export function variationToggle(page: Page, action: '켜기' | '끄기') {
  return page.getByRole('button', { name: action === '켜기' ? '놓아보기' : '놓아보기 켜짐, 누르면 끕니다' });
}
