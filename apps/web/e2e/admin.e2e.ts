// 판정: 관리 메뉴는 관리자에게만 보이고 열리는가, 관리자가 다른 사람의 복기방을 목록에서 보고 지울 수 있는가 (docs/QA.md §3 시나리오 10)
import { qaLoginAsAdmin } from './support/auth';
import { roomExists } from './support/db';
import { expect, test } from './support/fixtures';
import { statusScreen } from './support/room';
import { roomPath } from '../src/shared/utils/paths';

test('관리자가 아니면 관리 버튼이 없고 관리 화면도 열리지 않는다', async ({ page, newVisitor }) => {
  // 일반 회원(방장 QA 계정)
  await page.goto('/');
  await expect(page.getByRole('button', { name: /QA owner/ })).toBeVisible();
  await expect(page.locator('a[href="/admin"]')).toHaveCount(0);

  for (const path of ['/admin', '/admin/rooms', '/admin/consults', '/admin/lesson-requests', '/admin/reports']) {
    await page.goto(path);
    await expect(statusScreen(page, 'page-not-found')).toBeVisible();
  }

  const visitor = await newVisitor();

  await visitor.goto('/admin');
  await expect(visitor).toHaveURL(/\/login/);
});

test('관리자는 관리 메뉴에서 복기방을 보고 지운다', async ({ room, newVisitor }) => {
  const admin = await newVisitor();

  await qaLoginAsAdmin(admin);
  await admin.locator('a[href="/admin"]').click();
  await admin.waitForURL(/\/admin/);
  await admin.goto('/admin/rooms');

  const row = admin.getByTestId(`room-row-${room.id}`);

  await expect(row).toContainText('QA owner');
  // 멤버가 아닌 방에는 들어갈 수 없다
  await expect(row.locator(`a[href="${roomPath(room.id)}"]`)).toHaveCount(0);
  await admin.goto(roomPath(room.id));
  await expect(statusScreen(admin, 'room-unavailable')).toBeVisible();

  await admin.goto('/admin/rooms');
  await row.getByTestId('delete-open').click();
  await admin.getByTestId('delete-confirm').click();
  await expect(row).toHaveCount(0);
  expect(roomExists(room.id)).toBe(false);

  await admin.locator('a[href="/admin/reports"]').click();
  await expect(admin).toHaveURL(/\/admin\/reports$/);
});
