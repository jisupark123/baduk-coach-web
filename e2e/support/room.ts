import { expect, type Page } from '@playwright/test';

export interface Room {
  id: string;
  title: string;
  /** 판 줄 수 */
  size: number;
}

/** 홈의 새 복기실 다이얼로그로 방을 만들고 방 화면이 뜰 때까지 기다린다. 실행마다 새 방이다. */
export async function createRoom(page: Page, title: string, size = 9): Promise<Room> {
  await page.goto('/');
  await page.getByRole('button', { name: '복기 도구 시작하기' }).click();

  const dialog = page.getByRole('dialog', { name: '새 복기실' });

  await dialog.getByLabel('이름').fill(title);
  await dialog.getByLabel('판 크기').selectOption(String(size));
  await dialog.getByRole('button', { name: '만들기' }).click();

  await page.waitForURL(/\/rooms\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  // 빈 판에서 시작한다
  await expect(page.getByTestId('sequence-counter')).toHaveText('0/0');

  return { id: new URL(page.url()).pathname.split('/').pop() ?? '', title, size };
}

/** 방장 사이드바의 `링크 복사`로 초대 링크를 받는다. 클립보드를 읽으려고 권한을 준다. */
export async function copyInviteUrl(page: Page): Promise<string> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin });
  await page.getByRole('button', { name: '링크 복사' }).click();
  await expect(page.getByRole('button', { name: '복사됨' })).toBeVisible();

  const url = await page.evaluate(() => navigator.clipboard.readText());

  expect(url).toMatch(/\/invite\/[^/]+$/);

  return url;
}

/** 입장 요청을 보낸 쪽이 방장 승인을 기다리는 화면 */
export async function expectJoinWaiting(page: Page) {
  await expect(page.getByRole('heading', { name: '방장이 입장 승인 여부를 검토 중입니다…' })).toBeVisible();
}

/** 방장이 입장 요청 대기열의 맨 위 요청을 허용한다. 요청은 realtime broadcast 로 새로고침 없이 나타난다. */
export async function approveFirstJoinRequest(owner: Page) {
  await expect(owner.getByText('입장 요청', { exact: true })).toBeVisible();
  await owner.getByRole('button', { name: '입장 허용' }).first().click();
  await expect(owner.getByText('입장 요청', { exact: true })).toBeHidden();
}

/** 승인된 참가자가 대기 화면 폴링(3초)으로 방에 들어왔는가 */
export async function expectInRoom(page: Page, room: Room) {
  await page.waitForURL(`**/rooms/${room.id}`, { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: room.title })).toBeVisible();
}
