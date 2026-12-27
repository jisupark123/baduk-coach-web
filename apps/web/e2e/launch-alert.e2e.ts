// 판정: 기보 리포트 신청 창에서 번호를 남기면 올린 기보까지 저장되는가 (docs/QA.md §3 시나리오 14)
import { sql } from './support/db';
import { expect, test } from './support/fixtures';

test('출시 알림을 신청하면 번호와 기보가 저장된다', async ({ newVisitor }) => {
  const mark = `e2e-${Date.now()}`;
  const sgf = `(;SZ[9]C[${mark}];B[ee])`;
  const saved = () =>
    sql(
      `select phone, plan_id, reports, sgf, is_internal from private.report_launch_alerts where sgf like '%${mark}%'`,
    );
  const visitor = await newVisitor();

  await visitor.goto('/');
  await visitor.getByTestId('report-apply-report-trial').click();
  await visitor
    .getByTestId('report-apply-file')
    .setInputFiles({ name: 'game.sgf', mimeType: 'application/x-go-sgf', buffer: Buffer.from(sgf) });
  await visitor.getByTestId('report-apply-submit').click();

  await visitor.getByTestId('launch-alert-phone').fill('1234');
  await visitor.getByTestId('launch-alert-agree').check();
  await visitor.getByTestId('launch-alert-submit').click();
  await expect(visitor.getByTestId('launch-alert-phone')).toHaveAttribute('aria-invalid', 'true');
  expect(saved()).toBe('');

  await visitor.getByTestId('launch-alert-phone').fill('010-0000-0002');
  await visitor.getByTestId('launch-alert-submit').click();
  await expect(visitor.getByTestId('launch-alert-done')).toBeVisible();
  expect(saved()).toBe(`01000000002|report-trial|1|${sgf}|t`);

  sql(`delete from private.report_launch_alerts where sgf like '%${mark}%'`);
});
