// 판정: 보기 전용·놓아보기 모드 전환이 방 전원에게 반영되고 판 클릭의 의미가 바뀌는가 (docs/QA.md §3 시나리오 5)
import { clickPoint, expectSequence, moveSequence } from './support/board';
import { expect, test } from './support/fixtures';

test('보기 전용을 켜면 판 클릭이 수순 넘기기가 되고, 참가자에게도 보기 전용으로 보이며, 그 위에서 놓아보기를 열 수 있다', async ({
  page,
  room,
  admitMember,
}) => {
  const member = await admitMember();

  await clickPoint(page, 2, 2, room.size);
  await expectSequence(page, 1, 1);
  await clickPoint(page, 6, 6, room.size);
  await expectSequence(page, 2, 2);
  await moveSequence(page, '처음으로');
  await expectSequence(member, 0, 2);

  const viewOnly = page.getByRole('button', { name: /보기 전용/ });

  await expect(viewOnly).toHaveAttribute('aria-pressed', 'false');
  await viewOnly.click();
  await expect(viewOnly).toHaveAttribute('aria-pressed', 'true');

  // 참가자: 반상 배지가 뜬다
  await expect(member.getByTestId('board-stage').getByText('보기 전용')).toBeVisible();

  // 빈 자리를 눌러도 착수하지 않고 한 수 넘긴다
  await clickPoint(page, 4, 4, room.size);
  await expectSequence(page, 1, 2);
  await expectSequence(member, 1, 2);

  // 보기 전용 중에도 놓아보기는 열 수 있다. 그동안 방장의 보기 전용 버튼은 막힌다
  await member.getByRole('button', { name: '놓아보기' }).click();
  await expect(page.getByTestId('board-stage').getByText('놓아보기 중')).toBeVisible();
  await expect(viewOnly).toBeDisabled();

  // 놓아보기를 끝내면 보기 전용으로 그대로 돌아온다
  await member.getByRole('button', { name: '놓아보기 켜짐, 누르면 끕니다' }).click();
  await expect(page.getByTestId('board-stage').getByText('보기 전용')).toBeVisible();
  await expect(viewOnly).toBeEnabled();

  await viewOnly.click();
  await expect(viewOnly).toHaveAttribute('aria-pressed', 'false');
  await expect(member.getByTestId('board-stage').getByText('보기 전용')).toBeHidden();
});

test('놓아보기는 방 전원이 함께 들어가고, 끝내면 원본 수순으로 돌아온다', async ({ page, room, admitMember }) => {
  const member = await admitMember();

  await clickPoint(page, 2, 2, room.size);
  await expectSequence(page, 1, 1);
  await clickPoint(page, 6, 6, room.size);
  await expectSequence(page, 2, 2);
  await expectSequence(member, 2, 2);

  await page.getByRole('button', { name: '놓아보기' }).click();

  // 두 화면 모두 분기로 넘어간다 — 배지와 참고도 재생 위치, 분기 수순은 0 부터
  for (const view of [page, member]) {
    await expect(view.getByTestId('board-stage').getByText('놓아보기 중')).toBeVisible();
    await expect(view.getByRole('slider', { name: '참고도 재생 위치' })).toBeVisible();
    await expectSequence(view, 0, 0);
  }

  await clickPoint(page, 4, 4, room.size);
  await expectSequence(page, 1, 1);
  await expectSequence(member, 1, 1);

  // 끝내기 — 분기는 사라지고 원본 수순(2수)은 그대로다
  await page.getByRole('button', { name: '놓아보기 켜짐, 누르면 끕니다' }).click();

  for (const view of [page, member]) {
    await expect(view.getByTestId('board-stage').getByText('놓아보기 중')).toBeHidden();
    await expect(view.getByRole('slider', { name: '재생 위치', exact: true })).toBeVisible();
    await expectSequence(view, 2, 2);
  }
});
