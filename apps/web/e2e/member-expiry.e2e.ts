// 판정: "나가기" 없이 떠난 사람이 유예 5분 안에는 멤버로 남아 승인 없이 돌아오는가, 유예가 지나면 방에서 빠지고 재입장 요청 → 방장 승인으로 돌아오는가, 방장도 같은 규칙으로 넘어가는가 (docs/QA.md §3 시나리오 7)
//   5분을 기다리지 않는다 — 멤버 활동 시각을 DB 에서 과거로 돌리고 pg_cron 이 하는 정리를 직접 한 번 돌린다(support/db.ts).
import type { Page } from '@playwright/test';

import { memberCount, runMemberExpiry } from './support/db';
import { expect, test } from './support/fixtures';
import { approveFirstJoinRequest, expectInRoom, expectJoinWaiting, statusScreen } from './support/room';
import { roomPath } from '../src/shared/utils/paths';

async function expectRejoinScreen(page: Page) {
  await expect(statusScreen(page, 'room-rejoin')).toBeVisible({ timeout: 15_000 });
}

test('탭을 닫은 참가자는 유예 안에서는 멤버로 남고, 승인 없이 다시 들어온다', async ({ room, admitMember }) => {
  const member = await admitMember();
  const context = member.context();

  await member.close();

  // 4분 끊김 — 아직 유예 안이다
  expect(runMemberExpiry({ roomId: room.id, who: 'others', ageMinutes: 4 })).toBe(0);
  expect(memberCount(room.id)).toBe(2);

  const returned = await context.newPage();

  await returned.goto(roomPath(room.id));
  await expectInRoom(returned, room);
});

test('유예가 지난 참가자는 방에서 빠지고, 재입장을 요청해 방장이 승인하면 다시 들어온다', async ({
  page,
  room,
  admitMember,
}) => {
  const member = await admitMember();

  // "나가기" 없이 떠난다
  await member.goto('/');

  expect(runMemberExpiry({ roomId: room.id, who: 'others', ageMinutes: 6 })).toBe(1);
  expect(memberCount(room.id)).toBe(1);

  // 방은 살아 있다 — 종료 안내가 아니라 재입장 안내가 나온다
  await member.goto(roomPath(room.id));
  await expectRejoinScreen(member);

  await member.getByTestId('rejoin-request').click();
  await expectJoinWaiting(member);

  // 대기 중에 새로고침해도 대기 화면이 유지된다
  await member.reload();
  await expectJoinWaiting(member);

  await approveFirstJoinRequest(page);
  await expectInRoom(member, room);
  expect(memberCount(room.id)).toBe(2);
});

test('방 화면을 열어 둔 채 유예가 지나 내보내지면 열린 탭이 재입장 안내로 바뀐다', async ({ room, admitMember }) => {
  // 신호가 끊긴 상황(예: 모바일 백그라운드에서 5분 넘게 멈춤)을 정리 직전에 활동 시각을 돌려 흉내 낸다
  const member = await admitMember();

  expect(runMemberExpiry({ roomId: room.id, who: 'others', ageMinutes: 6 })).toBe(1);

  // 멤버 행이 지워지며 members 이벤트가 나가고, 방 상태를 다시 읽으면 방이 보이지 않아 새 문서를 받는다
  await expectRejoinScreen(member);
});

test('방장의 신호가 유예를 넘겨 끊기면 남은 참가자가 방장이 되고, 이전 방장은 재입장을 요청해야 한다', async ({
  page,
  room,
  admitMember,
}) => {
  const member = await admitMember();

  await page.goto('/');

  // 4분 끊김 — 아직 방장이다
  expect(runMemberExpiry({ roomId: room.id, who: 'owner', ageMinutes: 4 })).toBe(0);

  expect(runMemberExpiry({ roomId: room.id, who: 'owner', ageMinutes: 6 })).toBe(1);
  // 방장 전용 도구(초대 링크)가 새 방장에게 열린다
  await expect(member.getByTestId('copy-invite')).toBeVisible({ timeout: 15_000 });
  expect(memberCount(room.id)).toBe(1);

  await page.goto(roomPath(room.id));
  await expectRejoinScreen(page);
});
