import { expect, type Page } from '@playwright/test';

/**
 * 반상 위 교차점을 누른다. 반상은 canvas 라 교차점마다 요소가 없다 — `@dodagames/go`의 CanvasBoard 와 같은 식으로 자리를 계산한다.
 * 판 가장자리 여백은 `판 폭 × 0.7 / 줄 수`, 교차점 간격은 남은 폭을 `줄 수 - 1`로 나눈 값이다(라이브러리 내부 상수 0.7).
 * `column`·`row`는 왼쪽 위가 0, 0 이다. 눌린 자리는 가장 가까운 교차점으로 반올림되므로 테두리 몇 px 의 차이는 문제 되지 않는다.
 */
export async function clickPoint(
  page: Page,
  column: number,
  row: number,
  size: number,
  button: 'left' | 'right' = 'left',
) {
  const canvas = page.getByTestId('board-stage').locator('canvas');
  const box = await canvas.boundingBox();

  if (!box) throw new Error('반상 canvas 가 화면에 없습니다');

  const margin = (box.width * 0.7) / size;
  const gap = (box.width - 2 * margin) / (size - 1);

  await canvas.click({ button, position: { x: margin + column * gap, y: margin + row * gap } });
}

/**
 * 수순 표시("현재 / 전체")를 기다린다. 판에 돌이 놓였는지는 canvas 를 읽지 않고 이 표시로 판정한다.
 * 놓아보기 중에는 같은 자리에 참고도 수순이 나온다.
 */
export async function expectSequence(page: Page, current: number, total: number) {
  await expect(page.getByTestId('sequence-counter')).toHaveText(`${current}/${total}`);
}

export type SequenceButton = 'first' | 'prev' | 'next' | 'last';

export function sequenceButton(page: Page, button: SequenceButton) {
  return page.getByTestId(`sequence-${button}`);
}

/** 수순 이동 버튼을 누른다 */
export async function moveSequence(page: Page, button: SequenceButton) {
  await sequenceButton(page, button).click();
}

/** 반상 위에 뜨는 모드 표시(BoardStage.tsx) */
export function boardMode(page: Page, mode: 'variation' | 'view-only') {
  return page.getByTestId(`board-mode-${mode}`);
}

/** 놓아보기를 켜거나 끈다. 지금 반대 상태인지 먼저 기다린다 — 상대가 바꾼 상태가 늦게 와도 거꾸로 누르지 않는다 */
export async function setVariation(page: Page, on: boolean) {
  const toggle = page.getByTestId('variation-toggle');

  await expect(toggle).toHaveAttribute('aria-pressed', String(!on));
  await toggle.click();
}
