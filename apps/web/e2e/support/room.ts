import { expect, type Page } from '@playwright/test';

import { OWNER, withAdminRole } from './auth';
import { ROOM_ID_PATTERN } from './db';
import { roomPath } from '../../src/shared/utils/paths';

export interface Room {
  id: string;
  /** 판 줄 수 */
  size: number;
}

/**
 * 관리 화면의 새 복기실 다이얼로그로 방을 만들고 방 화면이 뜰 때까지 기다린다. 실행마다 새 방이다.
 * `page`는 방장(`OWNER`) 세션이어야 한다. 방장은 일반 회원이라 방을 만드는 동안만 관리자 역할을 준다.
 */
export async function createRoom(page: Page, size = 9): Promise<Room> {
  await withAdminRole(OWNER, async () => {
    await page.goto('/admin/rooms');
    await page.getByTestId('create-room-open').click();
    await page.getByTestId('create-room-size').selectOption(String(size));
    await page.getByTestId('create-room-submit').click();

    await page.waitForURL(new RegExp(`/rooms\\?id=${ROOM_ID_PATTERN}$`));
  });

  // 빈 판에서 시작한다
  await expect(page.getByTestId('sequence-counter')).toHaveText('0/0');

  return { id: new URL(page.url()).searchParams.get('id') ?? '', size };
}

/** 방장 사이드바의 복사 버튼으로 초대 링크를 받는다. 클립보드를 읽으려고 권한을 준다. */
export async function copyInviteUrl(page: Page): Promise<string> {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(page.url()).origin });
  // 앞 시나리오가 복사한 다른 방의 링크를 읽지 않게 비우고 시작한다
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByTestId('copy-invite').click();

  const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());

  await expect.poll(readClipboard).toMatch(/\/invite\?token=[^&]+$/);

  return readClipboard();
}

/**
 * 화면 전체를 쓰는 상태 안내(StatusScreen).
 * `page-not-found` 없는 페이지, `room-unavailable` 들어갈 수 없는 방, `room-rejoin` 재입장 안내, `join-waiting` 승인 대기, `join-gone` 기다리던 요청이 사라짐
 */
export function statusScreen(
  page: Page,
  id: 'page-not-found' | 'room-unavailable' | 'room-rejoin' | 'join-waiting' | 'join-gone',
) {
  return page.getByTestId(id).filter({ visible: true });
}

/** 입장 요청을 보낸 쪽이 방장 승인을 기다리는 화면 */
export async function expectJoinWaiting(page: Page) {
  await expect(statusScreen(page, 'join-waiting')).toBeVisible();
}

/** 방장이 입장 요청 대기열의 맨 위 요청을 허용한다. 요청은 realtime broadcast 로 새로고침 없이 나타난다. */
export async function approveFirstJoinRequest(owner: Page) {
  await owner.getByTestId('join-approve').first().click();
  await expect(owner.getByTestId('join-request')).toHaveCount(0);
}

/** 승인된 참가자가 대기 화면 폴링(3초)으로 방에 들어왔는가 */
export async function expectInRoom(page: Page, room: Room) {
  await page.waitForURL((url) => `${url.pathname}${url.search}` === roomPath(room.id), { timeout: 15_000 });
  await expect(page.getByTestId('board-stage')).toBeVisible();
}
