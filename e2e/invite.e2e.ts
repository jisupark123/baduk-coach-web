// 판정: 초대 링크 → 게스트로 참여 → 방장 승인 → 참가자가 방에 들어오는가 (docs/QA.md §3 시나리오 3)
import { expect, test } from './support/fixtures';
import { approveFirstJoinRequest, copyInviteUrl, expectInRoom, expectJoinWaiting } from './support/room';

test('초대 링크로 게스트가 입장을 요청하고, 방장이 승인하면 방에 들어온다', async ({ page, room, newVisitor }) => {
  const inviteUrl = await copyInviteUrl(page);

  await expect(page.getByText('(1/5)')).toBeVisible();

  // 로그인하지 않은 브라우저 — 초대 화면의 '게스트로 참여하기'로 익명 계정을 만든다
  const guest = await newVisitor();

  await guest.goto(inviteUrl);
  await expect(guest.getByRole('heading', { name: '복기실에 초대받았습니다' })).toBeVisible();
  await guest.getByRole('button', { name: '게스트로 참여하기' }).click();
  await expectJoinWaiting(guest);

  // 요청은 방장 화면에 새로고침 없이 나타난다
  await approveFirstJoinRequest(page);
  await expectInRoom(guest, room);

  // 방장 쪽: 인원이 늘고 참가자 관리 목록에 게스트가 보인다(이름은 '게스트 N'으로 자동 배정)
  await expect(page.getByText('(2/5)')).toBeVisible();
  await expect(page.getByText('참가자 관리')).toBeVisible();
  await expect(page.getByText(/^게스트 \d+$/)).toBeVisible();

  // 참가자 쪽: 방장 전용 도구(초대 링크)는 보이지 않는다
  await expect(guest.getByTestId('sequence-counter')).toHaveText('0/0');
  await expect(guest.getByRole('button', { name: '링크 복사' })).toHaveCount(0);
});
