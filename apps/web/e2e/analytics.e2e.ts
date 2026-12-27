// 판정: 방문자의 행동이 한 방문으로 묶여 DB 에 도착하고, 초대 토큰은 남지 않는가. 관리자의 방문을 가르는가 (docs/QA.md §3 시나리오 13)
import { qaLoginAsAdmin } from './support/auth';
import { sql } from './support/db';
import { expect, test } from './support/fixtures';

/** 이 캠페인으로 시작한 방문의 기록을 `kind path` 로 돌려준다 */
const recorded = (campaign: string) =>
  sql(
    `select kind || ' ' || path from private.analytics_events where visit_id in (
       select visit_id from private.analytics_events where kind = 'visit_started' and props->>'utm_campaign' = '${campaign}'
     )`,
  ).split('\n');

test('방문자의 행동이 한 방문으로 남는다', async ({ newVisitor }) => {
  const campaign = `e2e-${Date.now()}`;
  const visitor = await newVisitor();

  await visitor.goto(`/?utm_campaign=${campaign}`);
  await visitor.getByTestId('faq-beginner').locator('summary').click();
  await visitor.locator('footer a[href="/lesson-policy"]').click();
  await visitor.waitForURL('**/lesson-policy');
  // 문서를 새로 여는 이동 — 앞 문서에서 보내지 못한 기록도 잃지 않아야 한다
  await visitor.goto('/invite?token=e2e-secret-token');
  await expect(visitor.getByTestId('join-as-guest')).toBeVisible();

  await expect
    .poll(() => recorded(campaign), { timeout: 20_000 })
    .toEqual(
      expect.arrayContaining([
        'visit_started /',
        'page_viewed /',
        'faq_opened /',
        'page_left /',
        'page_viewed /lesson-policy',
        'page_left /lesson-policy',
        'page_viewed /invite/[token]',
      ]),
    );
  expect(sql(`select count(*) from private.analytics_events e where e::text like '%e2e-secret-token%'`)).toBe('0');
});

test('관리자로 로그인한 방문은 관리자의 기록으로 남는다', async ({ newVisitor }) => {
  const campaign = `e2e-admin-${Date.now()}`;
  const admin = await newVisitor();

  await qaLoginAsAdmin(admin);
  // 로그인한 탭은 방문이 이미 시작됐다. 새 탭이 새 방문이다
  const tab = await admin.context().newPage();

  await tab.goto(`/?utm_campaign=${campaign}`);
  await expect
    .poll(() => sql(`select is_internal from private.analytics_events where props->>'utm_campaign' = '${campaign}'`), {
      timeout: 20_000,
    })
    .toBe('t');
});
