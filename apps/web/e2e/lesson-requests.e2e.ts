// 판정: 방문자의 변경·취소·환불 요청이 저장되고, 관리자가 목록에서 보고 지울 수 있는가 (docs/QA.md §3 시나리오 12)
import { qaLoginAsAdmin } from './support/auth';
import { expect, test } from './support/fixtures';

test('방문자가 환불을 요청하고 관리자가 확인한 뒤 지운다', async ({ newVisitor }) => {
  const name = `e2e 요청 ${Date.now()}`;
  const lesson = '1월 5일 수업';
  const visitor = await newVisitor();

  await visitor.goto('/lesson-policy');
  await visitor.getByTestId('lesson-request-kind-refund').check();
  await visitor.getByTestId('lesson-request-name').fill(name);
  await visitor.getByTestId('lesson-request-phone').fill('1234');
  await visitor.getByTestId('lesson-request-lesson').fill(lesson);
  await visitor.getByTestId('lesson-request-submit').click();

  // 번호가 틀리면 보내지 않고, 적은 내용은 남아 있다
  await expect(visitor.getByTestId('lesson-request-phone')).toHaveAttribute('aria-invalid', 'true');
  await expect(visitor.getByTestId('lesson-request-lesson')).toHaveValue(lesson);

  await visitor.getByTestId('lesson-request-phone').fill('010-0000-0001');
  await visitor.getByTestId('lesson-request-submit').click();
  await expect(visitor.getByTestId('lesson-request-done')).toBeVisible();

  const admin = await newVisitor();

  await qaLoginAsAdmin(admin, '/admin/lesson-requests');

  const row = admin.getByTestId('lesson-request-row').filter({ hasText: name });

  await expect(row).toContainText(lesson);
  await expect(row.locator('a[href="tel:01000000001"]')).toHaveCount(1);
  await row.getByTestId('delete-open').click();
  await admin.getByTestId('delete-confirm').click();
  await expect(row).toHaveCount(0);
});
