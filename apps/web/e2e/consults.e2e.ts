// 판정: 방문자의 상담 신청이 저장되고, 관리자가 목록에서 보고 지울 수 있는가 (docs/QA.md §3 시나리오 11)
import { qaLoginAsAdmin } from './support/auth';
import { expect, test } from './support/fixtures';

test('방문자가 상담을 신청하고 관리자가 확인한 뒤 지운다', async ({ newVisitor }) => {
  const name = `e2e 상담 ${Date.now()}`;
  const wish = '중반 전투';
  const visitor = await newVisitor();

  await visitor.goto('/');
  await visitor.getByTestId('consult-name').fill(name);
  await visitor.getByTestId('consult-phone').fill('1234');
  await visitor.getByTestId('consult-wish').fill(wish);
  await visitor.getByTestId('consult-lesson').selectOption({ index: 1 });
  await visitor.getByTestId('consult-agree').check();

  const lesson = await visitor.getByTestId('consult-lesson').inputValue();

  await visitor.getByTestId('consult-submit').click();

  // 번호가 틀리면 보내지 않고, 적은 내용은 남아 있다
  await expect(visitor.getByTestId('consult-phone')).toHaveAttribute('aria-invalid', 'true');
  await expect(visitor.getByTestId('consult-wish')).toHaveValue(wish);

  await visitor.getByTestId('consult-phone').fill('010-0000-0001');
  await visitor.getByTestId('consult-submit').click();
  await expect(visitor.getByTestId('consult-done')).toBeVisible();

  const admin = await newVisitor();

  await qaLoginAsAdmin(admin, '/admin/consults');

  const row = admin.getByTestId('consult-row').filter({ hasText: name });

  await expect(row).toContainText(wish);
  await expect(row).toContainText(lesson);
  await expect(row.locator('a[href="tel:01000000001"]')).toHaveCount(1);
  await row.getByTestId('delete-open').click();
  await admin.getByTestId('delete-confirm').click();
  await expect(row).toHaveCount(0);
});
