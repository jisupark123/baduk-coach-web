// 판정: 구글 로그인을 취소하고 돌아와도 가려던 곳과 게스트 자격이 남는가 (docs/QA.md §3 시나리오 15)
import { expect, test } from './support/fixtures';
import { copyInviteUrl, expectJoinWaiting } from './support/room';

test('초대 링크에서 로그인을 취소하면 초대 화면으로 돌아갈 수 있고, 게스트 요청이 그대로 남는다', async ({
  page,
  room,
  newVisitor,
}) => {
  expect(room.id).not.toBe('');

  const { pathname, search } = new URL(await copyInviteUrl(page));
  const invite = `${pathname}${search}`;
  const guest = await newVisitor();

  await guest.goto(invite);
  await guest.getByTestId('join-as-guest').click();
  await expectJoinWaiting(guest);

  // 구글에서 취소하면 Supabase 가 이 주소로 돌려보낸다
  await guest.goto(
    `/auth/callback?next=${encodeURIComponent(invite)}&error=access_denied&error_description=${encodeURIComponent('The user denied the request')}`,
  );
  await expect(guest.getByTestId('login-error')).toBeVisible();
  expect(new URL(guest.url()).searchParams.get('next')).toBe(invite);

  // 게스트 세션이 남아 있어 참여 방식을 다시 고르지 않는다
  await guest.locator(`a[href="${invite}"]`).click();
  await expectJoinWaiting(guest);
});
