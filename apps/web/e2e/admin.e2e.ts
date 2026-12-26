// 판정: 관리 메뉴는 관리자에게만 보이고 열리는가, 관리자가 다른 사람의 복기방을 목록에서 보고 지울 수 있는가 (docs/QA.md §3 시나리오 10)
import { qaLoginAsAdmin } from './support/auth';
import { roomExists } from './support/db';
import { expect, test } from './support/fixtures';

test('관리자가 아니면 관리 버튼이 없고 관리 화면도 열리지 않는다', async ({ page, newVisitor }) => {
  // 일반 회원(방장 QA 계정)
  await page.goto('/');
  await expect(page.getByRole('button', { name: /QA owner/ })).toBeVisible();
  await expect(page.getByRole('link', { name: '관리', exact: true })).toHaveCount(0);

  for (const path of ['/admin', '/admin/rooms', '/admin/reports']) {
    expect((await page.goto(path))?.status()).toBe(404);
  }

  const visitor = await newVisitor();

  await visitor.goto('/admin');
  await expect(visitor).toHaveURL(/\/login/);
});

test('관리자는 관리 메뉴에서 복기방을 보고 지운다', async ({ room, newVisitor }) => {
  const admin = await newVisitor();

  await qaLoginAsAdmin(admin);
  await admin.getByRole('link', { name: '관리', exact: true }).click();
  await expect(admin.getByRole('heading', { name: '복기방' })).toBeVisible();

  // 다른 시나리오가 남긴 방이 있을 수 있다. 방금 만든 방이 맨 위다
  const row = admin.getByRole('listitem').first();

  await expect(row).toContainText('QA owner님의 방');
  await expect(row).toContainText(`${room.size}줄 · 참가자 1명`);
  // 멤버가 아닌 방에는 들어갈 수 없다
  await expect(row.getByRole('link', { name: '들어가기' })).toHaveCount(0);
  await admin.goto(`/rooms/${room.id}`);
  await expect(admin.getByRole('heading', { name: '복기실에 들어갈 수 없습니다' })).toBeVisible();

  await admin.goto('/admin/rooms');
  await admin.getByRole('listitem').first().getByRole('button', { name: /삭제$/ }).click();
  await admin.getByRole('dialog').getByRole('button', { name: '삭제' }).click();
  await expect(admin.getByRole('dialog')).toHaveCount(0);
  expect(roomExists(room.id)).toBe(false);

  await admin.getByRole('link', { name: '기보 리포트' }).click();
  await expect(admin.getByRole('heading', { name: '기보 리포트 샘플' })).toBeVisible();
});
