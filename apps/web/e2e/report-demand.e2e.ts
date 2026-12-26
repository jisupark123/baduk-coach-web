// 판정: 방문자가 기보를 올리고 신청하면 접수되지 않았다고 알리고, 거친 단계만 익명으로 남는가 (docs/QA.md §3 시나리오 11)
import { sql } from './support/db';
import { expect, test } from './support/fixtures';

const sgfFile = (content: string) => ({
  name: '내 기보.sgf',
  mimeType: 'application/x-go-sgf',
  buffer: Buffer.from(content),
});

test('기보 리포트 신청 창은 단계를 남기고 아직 준비 중이라고 알린다', async ({ newVisitor }, testInfo) => {
  const page = await newVisitor();
  const visitIds = new Set<string>();
  const sent: string[] = [];

  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().includes('/report_demand_events')) return;

    const body = request.postDataJSON() as { visit_id: string };

    visitIds.add(body.visit_id);
    sent.push(request.postData() ?? '');
  });

  try {
    await page.goto('/');
    await expect(page.getByRole('link', { name: '무료 상담 신청하기' })).toHaveCount(2);

    const card = page
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: '기보 리포트', exact: true }) });

    await card.getByText('8판', { exact: true }).click();
    await card.getByRole('button', { name: '기보 리포트 신청하기' }).click();

    const dialog = page.getByRole('dialog');
    const submit = dialog.getByRole('button', { name: '신청하기' });

    await expect(dialog.getByText('160,000원')).toBeVisible();
    await expect(submit).toBeDisabled();

    await dialog.getByLabel('기보 파일', { exact: true }).setInputFiles(sgfFile('기보가 아닌 글'));
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(submit).toBeDisabled();

    await dialog.getByLabel('기보 파일', { exact: true }).setInputFiles(sgfFile('(;GM[1]SZ[19];B[pd];W[dp])'));
    await expect(dialog.getByText('내 기보.sgf')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('apply.png') });
    await submit.click();
    await expect(dialog.getByText('기보 리포트는 아직 준비하고 있어요')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('done.png') });

    await expect.poll(() => visitIds.size).toBe(1);

    const [visitId] = visitIds;

    expect(visitId).toMatch(/^[0-9a-f-]{36}$/);
    await expect
      .poll(() =>
        sql(
          `select string_agg(step, ',' order by step) from public.report_demand_events where visit_id = '${visitId}' and plan_id = 'report' and reports = 8`,
        ),
      )
      .toBe('file,file_invalid,open,submit');
    // 기보와 파일 이름은 보내지 않는다
    expect(sent.join()).not.toContain('내 기보');
    expect(sent.join()).not.toContain('B[pd]');

    await dialog.getByRole('button', { name: '확인했어요' }).click();
    await expect(dialog).toBeHidden();
    for (const [id, name] of [
      ['price', 'cards'],
      ['apply', 'consult'],
    ] as const) {
      await page.locator(`#${id}`).screenshot({ path: testInfo.outputPath(`${name}.png`) });
    }
  } finally {
    for (const id of visitIds) {
      if (/^[0-9a-f-]{36}$/.test(id)) sql(`delete from public.report_demand_events where visit_id = '${id}'`);
    }
  }
});
