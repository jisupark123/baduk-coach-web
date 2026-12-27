// 판정: 방 화면이 활동 신호를 보내는가, 신호가 끊긴 방만 정리되는가, 정리된 방에 있던 사람·다시 들어오는 사람이 종료 안내를 보는가 (docs/QA.md §3 시나리오 6)
//   10분을 기다리지 않는다 — 활동 시각을 DB 에서 과거로 돌리고 pg_cron 이 하는 정리를 직접 한 번 돌린다(support/db.ts).
import type { Page } from '@playwright/test';

import { ageRoom, roomExists, roomIdleSeconds, runCleanup } from './support/db';
import { expect, test } from './support/fixtures';
import { statusScreen } from './support/room';
import { roomPath } from '../src/shared/utils/paths';

/** 방 화면이 `touch_room` RPC 를 보내고 서버가 true(멤버)로 답하는 것을 기다린다 */
async function waitForTouch(page: Page) {
  const response = await page.waitForResponse(
    (res) => res.url().includes('/rest/v1/rpc/touch_room') && res.request().method() === 'POST',
  );

  expect(response.ok()).toBe(true);
  expect(await response.json()).toBe(true);
}

async function expectRoomEnded(page: Page) {
  await expect(statusScreen(page, 'room-unavailable')).toBeVisible({ timeout: 15_000 });
}

test('방 화면을 열면 활동 신호를 보내 마지막 활동 시각이 갱신된다', async ({ page, room }) => {
  ageRoom(room.id, 5);
  expect(roomIdleSeconds(room.id)).toBeGreaterThanOrEqual(5 * 60);

  // 새로 열 때(새로고침) 곧바로 한 번 보낸다. 새 문서가 시작된 뒤부터 기다린다 — 이전 문서가 보낸 신호는
  // 페이지를 떠나며 응답 본문을 읽을 수 없다
  await page.reload({ waitUntil: 'commit' });
  await waitForTouch(page);

  expect(roomIdleSeconds(room.id)).toBeLessThan(30);
});

test('참가자가 화면을 열어 둔 방은 정리되지 않는다', async ({ page, room, admitMember }) => {
  const member = await admitMember();

  // 방금 신호를 보낸 방 — 정리를 돌려도 남는다
  runCleanup();

  expect(roomExists(room.id)).toBe(true);
  await expect(page.getByTestId('board-stage')).toBeVisible();
  await expect(member.getByTestId('board-stage')).toBeVisible();
});

test('참가자가 모두 탭을 닫고 신호가 끊기면 방이 정리되고, 다시 열면 종료 안내가 나온다', async ({
  page,
  room,
  admitMember,
}) => {
  const member = await admitMember();

  // "나가기" 없이 떠난다 — 참가자는 탭을 닫고 방장은 홈으로 간다. 멤버 행은 그대로 남아 있다
  await member.close();
  await page.goto('/');

  // 9분 유휴는 아직 남는다
  runCleanup({ roomId: room.id, ageMinutes: 9 });
  expect(roomExists(room.id)).toBe(true);

  // 10분을 넘기면 정리된다
  runCleanup({ roomId: room.id, ageMinutes: 11 });
  expect(roomExists(room.id)).toBe(false);

  await page.goto(roomPath(room.id));
  await expectRoomEnded(page);
});

test('방 화면을 열어 둔 채 방이 정리되면 열린 탭이 종료 안내로 바뀐다', async ({ page, room, admitMember }) => {
  // 신호가 끊긴 상황(예: 모바일 백그라운드에서 10분 넘게 멈춤)을 정리 직전에 활동 시각을 돌려 흉내 낸다
  const member = await admitMember();

  runCleanup({ roomId: room.id, ageMinutes: 11 });
  expect(roomExists(room.id)).toBe(false);

  // 멤버 행이 cascade 로 지워지며 members 이벤트가 나가고, 방 상태를 다시 읽으면 방이 없어 not-found 로 간다.
  // 이벤트를 놓친 탭도 탭 복귀(재동기화)에서 같은 판정을 하므로 참가자 쪽은 새로고침 없이 기다리기만 한다
  await expectRoomEnded(page);
  await expectRoomEnded(member);
});
