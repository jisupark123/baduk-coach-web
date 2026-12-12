// 판정: 방장의 착수·수순 이동이 참가자 화면에 새로고침 없이 반영되는가, 참가자의 이동도 방장에게 반영되는가 (docs/QA.md §3 시나리오 4)
import { clickPoint, expectSequence, moveSequence } from './support/board';
import { test } from './support/fixtures';

test('방장의 착수·수순 이동이 참가자 화면에 실시간으로 반영된다', async ({ page, room, admitMember }) => {
  const member = await admitMember();

  await expectSequence(member, 0, 0);

  await clickPoint(page, 4, 4, room.size);
  await expectSequence(page, 1, 1);
  await expectSequence(member, 1, 1);

  await clickPoint(page, 3, 4, room.size);
  await expectSequence(page, 2, 2);
  await expectSequence(member, 2, 2);

  // 재생 위치는 방 전원이 공유한다
  await moveSequence(page, '처음으로');
  await expectSequence(member, 0, 2);

  await moveSequence(page, '한 수 앞으로');
  await expectSequence(member, 1, 2);

  // 반대 방향 — 참가자(editor)가 옮겨도 방장 화면이 따라온다
  await moveSequence(member, '마지막으로');
  await expectSequence(member, 2, 2);
  await expectSequence(page, 2, 2);
});
