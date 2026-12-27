// 판정: 초대 링크 → 게스트로 참여 → 방장 승인 → 참가자가 방에 들어오는가, 기다리던 방이 사라지면 알려 주는가 (docs/QA.md §3 시나리오 3)
import { runCleanup } from './support/db';
import { expect, test } from './support/fixtures';
import { approveFirstJoinRequest, copyInviteUrl, expectInRoom, expectJoinWaiting, statusScreen } from './support/room';

test('초대 링크로 게스트가 입장을 요청하고, 방장이 승인하면 방에 들어온다', async ({ page, room, newVisitor }) => {
  const inviteUrl = await copyInviteUrl(page);

  // 로그인하지 않은 브라우저 — 초대 화면에서 게스트로 참여해 익명 계정을 만든다
  const guest = await newVisitor();

  await guest.goto(inviteUrl);
  await guest.getByTestId('join-as-guest').click();
  await expectJoinWaiting(guest);

  // 요청은 방장 화면에 새로고침 없이 나타난다
  await approveFirstJoinRequest(page);
  await expectInRoom(guest, room);

  // 방장 쪽: 참가자 목록에 게스트가 보인다
  await expect(page.getByTestId('other-member')).toHaveCount(1);

  // 참가자 쪽: 방장 전용 도구(초대 링크)는 보이지 않는다
  await expect(guest.getByTestId('sequence-counter')).toHaveText('0/0');
  await expect(guest.getByTestId('copy-invite')).toHaveCount(0);
});

test('승인을 기다리는 동안 방이 사라지면 대기 화면이 종료 안내로 바뀐다', async ({ page, room, newVisitor }) => {
  const inviteUrl = await copyInviteUrl(page);
  const guest = await newVisitor();

  await guest.goto(inviteUrl);
  await guest.getByTestId('join-as-guest').click();
  await expectJoinWaiting(guest);

  // 연결이 끊긴 것만으로는 사라졌다고 보지 않는다
  await guest.context().setOffline(true);
  await guest.waitForEvent('requestfailed');
  await expectJoinWaiting(guest);
  await guest.context().setOffline(false);

  runCleanup({ roomId: room.id, ageMinutes: 11 });
  await expect(statusScreen(guest, 'join-gone')).toBeVisible();
});
