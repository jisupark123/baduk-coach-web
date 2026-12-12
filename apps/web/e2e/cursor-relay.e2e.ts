// 판정: 두 브라우저의 커서가 실제 릴레이 소켓으로 오가는가, 릴레이가 죽거나 멈추면 Supabase Realtime 으로 넘어가 계속 보이는가,
// 릴레이가 돌아오면 다시 릴레이로 보내는가 (docs/QA.md §3 시나리오 8)
import { expectCursorVia, moveUntilRoute, watchSentCursors, type SentCursor } from './support/cursor';
import { expect, test } from './support/fixtures';

/** 시간을 로그와 리포트(annotation)에 함께 남긴다 */
function record(label: string, ms: number) {
  console.log(`[cursor-relay] ${label}: ${ms}ms`);
  test.info().annotations.push({ type: label, description: `${ms}ms` });
}

/** 방장(`page`)이 보낸 커서 메시지를 모은다. 이미 열린 소켓은 보이지 않으므로 방 화면을 다시 연다 */
async function watchOwnerCursors(page: Parameters<typeof watchSentCursors>[0]): Promise<SentCursor[]> {
  const sent = watchSentCursors(page);

  await page.reload();
  await page.getByTestId('board-stage').waitFor();

  return sent;
}

test('커서가 릴레이로 오가고, 릴레이가 죽으면 Supabase 로, 다시 뜨면 릴레이로 돌아간다', async ({
  page,
  admitMember,
  relay,
}) => {
  // 릴레이 재연결 백오프(1초부터 두 배, 최대 30초)를 기다린다
  test.setTimeout(150_000);

  const member = await admitMember();
  const sent = await watchOwnerCursors(page);

  // 1. 둘 다 릴레이에 붙으면 커서가 릴레이 소켓으로 나가고 상대 화면에서 움직인다
  await moveUntilRoute(page, sent, 'relay', { timeout: 30_000 });
  await expectCursorVia(page, member, sent, 'relay', [0.2, 0.3]);
  await expectCursorVia(page, member, sent, 'relay', [0.7, 0.6]);

  // 2. 릴레이 프로세스를 죽이면 Supabase 로 넘어가고 상대 화면의 커서가 계속 움직인다
  const killedAt = Date.now();

  await relay.kill();

  const failover = await moveUntilRoute(page, sent, 'supabase', { since: killedAt, timeout: 15_000 });

  record('릴레이 종료 → Supabase 로 첫 커서', failover.at - killedAt);
  await expectCursorVia(page, member, sent, 'supabase', [0.3, 0.7]);
  await expectCursorVia(page, member, sent, 'supabase', [0.8, 0.2]);

  // 3. 릴레이를 다시 띄우면 양쪽이 다시 붙고(재연결 백오프) 커서가 다시 릴레이 소켓으로 나간다
  const restartedAt = Date.now();

  await relay.restart();

  const healthyAt = Date.now();
  const recovered = await moveUntilRoute(page, sent, 'relay', { since: healthyAt, timeout: 60_000 });

  record('릴레이 다시 띄움 → /healthz 200', healthyAt - restartedAt);
  record('/healthz 200 → 릴레이로 첫 커서', recovered.at - healthyAt);
  await expectCursorVia(page, member, sent, 'relay', [0.25, 0.75]);
  await expectCursorVia(page, member, sent, 'relay', [0.65, 0.35]);
});

test('릴레이가 조용히 멈추면(SIGSTOP) ping 타임아웃으로 약 10초 안에 Supabase 로 넘어간다', async ({
  page,
  admitMember,
  relay,
}) => {
  test.setTimeout(150_000);

  const member = await admitMember();
  const sent = await watchOwnerCursors(page);

  await moveUntilRoute(page, sent, 'relay', { timeout: 30_000 });
  await expectCursorVia(page, member, sent, 'relay', [0.2, 0.3]);

  // 프로세스는 멈췄지만 TCP 는 살아 있다 — 브라우저는 소켓이 끊긴 줄 모르고, 응용 계층 ping(5초) · pong 대기(5초)로만 알아챈다
  const frozenAt = Date.now();

  relay.freeze();

  const failover = await moveUntilRoute(page, sent, 'supabase', { since: frozenAt, timeout: 15_000 });
  const lost = sent.filter((frame) => frame.at >= frozenAt && frame.at < failover.at && frame.route === 'relay').length;

  record('릴레이 멈춤 → Supabase 로 첫 커서', failover.at - frozenAt);
  console.log(`[cursor-relay] 멈춘 릴레이로 보내 사라진 커서 메시지: ${lost}개`);
  // 감지 상한은 ping 간격 + pong 대기(cursor-relay.ts, 약 10초). 마우스를 움직이는 간격(0.2초)만큼 여유를 둔다
  expect(failover.at - frozenAt).toBeLessThan(11_000);
  await expectCursorVia(page, member, sent, 'supabase', [0.3, 0.7]);

  // 되살리면 다시 릴레이로 돌아간다
  await relay.thaw();

  const thawedAt = Date.now();
  const recovered = await moveUntilRoute(page, sent, 'relay', { since: thawedAt, timeout: 60_000 });

  record('릴레이 되살림 → 릴레이로 첫 커서', recovered.at - thawedAt);
  await expectCursorVia(page, member, sent, 'relay', [0.65, 0.35]);
});
