// 판정: QA 로그인한 회원이 복기실을 만들고 들어가는가, 방장이 착수하면 수순이 늘고 수순 이동이 되는가 (docs/QA.md §3 시나리오 1·2)
import { clickPoint, expectSequence, moveSequence } from './support/board';
import { expect, test } from './support/fixtures';

test('QA 로그인한 회원이 관리 화면에서 복기실을 만들면 방 화면으로 들어간다', async ({ page, room }) => {
  // room fixture 가 관리 화면 → 새 복기실 다이얼로그 → 방 화면까지 확인했다. 방장 표시와 초대 링크는 방장에게만 보인다
  expect(room.id).not.toBe('');
  await expect(page.getByText('방장', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '초대 링크 복사' })).toBeVisible();
  await expect(page.getByTestId('board-stage').locator('canvas')).toBeVisible();
});

test('방장이 착수하면 수순이 늘고, 처음·이전·다음·끝으로 이동한다', async ({ page, room }) => {
  await clickPoint(page, 2, 2, room.size);
  await expectSequence(page, 1, 1);
  await clickPoint(page, 6, 6, room.size);
  await expectSequence(page, 2, 2);
  await clickPoint(page, 2, 6, room.size);
  await expectSequence(page, 3, 3);

  // 이미 돌이 있는 자리는 착수되지 않는다 — 다음 착수가 4수째가 되는지로 확인한다
  await clickPoint(page, 2, 2, room.size);
  await clickPoint(page, 6, 2, room.size);
  await expectSequence(page, 4, 4);

  await moveSequence(page, '처음으로');
  await expectSequence(page, 0, 4);
  await expect(page.getByRole('button', { name: '처음으로', exact: true })).toBeDisabled();

  await moveSequence(page, '한 수 앞으로');
  await expectSequence(page, 1, 4);

  await moveSequence(page, '마지막으로');
  await expectSequence(page, 4, 4);
  await expect(page.getByRole('button', { name: '마지막으로', exact: true })).toBeDisabled();

  await moveSequence(page, '한 수 뒤로');
  await expectSequence(page, 3, 4);

  // 착수와 재생 위치는 DB 에 남는다 — 새로고침해도 그대로다
  await page.reload();
  await expectSequence(page, 3, 4);
});
