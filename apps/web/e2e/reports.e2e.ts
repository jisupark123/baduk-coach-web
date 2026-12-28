// 판정: 관리자가 기보로 견본 리포트를 만들어 게시하면 방문자가 홈에서 열어 볼 수 있는가, 초안과 임시저장은 다른 사람에게 막히는가 (docs/QA.md §3 시나리오 9)
import { qaLoginAsAdmin } from './support/auth';
import { clickPoint, expectSequence, moveSequence } from './support/board';
import { sql } from './support/db';
import { expect, test } from './support/fixtures';
import { statusScreen } from './support/room';
import { reportPath } from '../src/shared/utils/paths';

const SIZE = 9;
// 원본 파일의 주석과 이름은 공개되면 안 된다 — 이름은 칸으로만 옮기고, 주석은 버린다
const SGF = `(;GM[1]FF[4]SZ[${SIZE}]PB[흑번 학생]PW[백번 상대]RE[W+R]C[비공개 메모];B[cc];W[gg];B[cg];W[gc])`;

test('관리자가 만든 리포트는 공개한 동안에만 방문자에게 보인다', async ({ newVisitor }) => {
  const page = await newVisitor();
  const title = `e2e 견본 ${Date.now()}`;

  try {
    await qaLoginAsAdmin(page, '/admin/reports');
    await page
      .getByTestId('report-file')
      .setInputFiles({ name: `${title}.sgf`, mimeType: 'application/x-go-sgf', buffer: Buffer.from(SGF) });
    await page.waitForURL(/\/admin\/reports\/edit\?id=[0-9a-f-]{36}$/);

    const reportId = new URL(page.url()).searchParams.get('id') ?? '';
    const reportUrl = reportPath(reportId);
    const status = page.getByTestId('report-status');

    await expect(page.getByTestId('report-title')).toHaveValue(title);
    await expect(page.getByTestId('report-playerBlack')).toHaveValue('흑번 학생');

    // 다 채우지 않으면 공개되지 않는다
    await page.getByTestId('report-publish').click();
    await expect(page.getByTestId('report-publish')).toBeEnabled();
    await expect(status).toHaveAttribute('data-published', 'false');

    // 첫 수를 두기 전의 판에도 해설을 쓸 수 있다. 대신할 수가 없어 "이 수 대신"은 나오지 않는다
    await moveSequence(page, 'first');
    await page.getByTestId('scene-add').click();
    await expect(page.getByTestId('scene-comment')).toBeVisible();
    await expect(page.getByTestId('variation-instead')).toHaveCount(0);
    await page.getByTestId('scene-remove').click();
    await expect(page.getByTestId('scene-add')).toBeVisible();

    await moveSequence(page, 'last');
    await expectSequence(page, 4, 4);
    await moveSequence(page, 'prev');
    await expectSequence(page, 3, 4);
    // 판을 누르면 다음 수, 오른쪽 클릭하면 이전 수로 간다
    await clickPoint(page, 4, 4, SIZE);
    await expectSequence(page, 4, 4);
    await clickPoint(page, 4, 4, SIZE, 'right');
    await expectSequence(page, 3, 4);
    await page.getByTestId('scene-add').click();
    await page.getByTestId('scene-comment').fill('여기가 급했어요.');

    const variationCount = page.getByTestId('variation-count');

    // 3수 대신 두는 참고도 — 돌이 있는 자리는 놓이지 않는다
    await page.getByTestId('variation-instead').click();
    await clickPoint(page, 6, 2, SIZE);
    await expect(variationCount).toHaveText('1');
    await clickPoint(page, 2, 2, SIZE);
    await clickPoint(page, 2, 6, SIZE);
    await expect(variationCount).toHaveText('2');
    // 참고도를 놓는 중에는 오른쪽 클릭이 한 수를 무른다
    await clickPoint(page, 4, 4, SIZE, 'right');
    await expect(variationCount).toHaveText('1');
    await clickPoint(page, 2, 6, SIZE);
    await expect(variationCount).toHaveText('2');
    await page.getByTestId('variation-done').click();

    // 다른 곳을 열었다 돌아와도 쓴 글이 남는다
    await page.getByTestId('tab-info').click();
    await expect(page.getByTestId('report-title')).toBeVisible();
    await page.getByTestId('tab-scene-3').click();
    await expect(page.getByTestId('scene-comment')).toHaveValue('여기가 급했어요.');
    await page.getByTestId('tab-closing').click();
    await page.getByTestId('report-summary').fill('총평이에요.');
    await page.getByTestId('report-study-plan').fill('사활을 풀어 보세요.');

    // 미리보기는 지금 편집 중인 내용을 보여 준다
    const preview = page.getByTestId('report-preview-view');

    await page.getByTestId('report-preview').click();
    await expect(preview.getByText('총평이에요.').first()).toBeVisible();
    await page.getByTestId('report-preview-close').click();
    await expect(preview).toHaveCount(0);

    // 저장 버튼 없이 임시저장되고, 새로고침해도 남아 있다
    await expect(status).toHaveAttribute('data-save', 'saved');
    await page.reload();
    await page.getByTestId('tab-closing').click();
    await expect(page.getByTestId('report-summary')).toHaveValue('총평이에요.');

    // 초안은 방문자에게 없는 페이지다
    const visitor = await newVisitor();
    const sample = visitor.getByTestId(`report-sample-${reportId}`);

    await visitor.goto(reportUrl);
    await expect(statusScreen(visitor, 'page-not-found')).toBeVisible();

    await page.getByTestId('report-publish').click();
    await expect(status).toHaveAttribute('data-published', 'true');

    await visitor.goto('/');
    // 견본을 고르면 장면과 참고도를 미리 보고, 전체 보기로 리포트를 연다
    await sample.click();
    await expect(visitor.getByText('여기가 급했어요.')).toBeVisible();
    await expect(visitor.getByTestId('report-sample-variation')).toBeVisible();
    await visitor.locator(`a[href="${reportUrl}"]`).click();
    await visitor.waitForURL((url) => `${url.pathname}${url.search}` === reportUrl);
    await expect(visitor.getByText(title).first()).toBeVisible();
    expect(await visitor.content()).not.toContain('비공개 메모');

    // 공개 중인 리포트를 고치면 임시저장만 되고, 방문자에게는 게시한 내용이 그대로 보인다
    const summary = page.getByTestId('report-summary');

    await summary.fill('고친 총평이에요.');
    await expect(status).toHaveAttribute('data-changed', 'true');
    await expect(status).toHaveAttribute('data-save', 'saved');
    await visitor.reload();
    await expect(visitor.getByText('총평이에요.', { exact: true }).first()).toBeAttached();
    await expect(visitor.getByText('고친 총평이에요.')).toHaveCount(0);

    // 다른 탭에서 먼저 저장하면 덮어쓰지 않고 멈춘다. 덮어쓰기를 고르면 저장된다
    const otherTab = await page.context().newPage();

    await otherTab.goto(page.url());
    await otherTab.getByTestId('tab-closing').click();
    await otherTab.getByTestId('report-summary').fill('다른 탭의 총평');
    await expect(otherTab.getByTestId('report-status')).toHaveAttribute('data-save', 'saved');
    await otherTab.close();
    await summary.fill('다시 고친 총평이에요.');
    await expect(status).toHaveAttribute('data-save', 'conflict');
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByTestId('report-overwrite').click();
    await expect(status).toHaveAttribute('data-save', 'saved');

    // 변경을 버리면 게시한 내용으로 돌아간다
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByTestId('report-revert').click();
    await expect(summary).toHaveValue('총평이에요.');
    await expect(status).toHaveAttribute('data-changed', 'false');

    // 게시해야 방문자에게 보인다
    await summary.fill('게시한 총평이에요.');
    await page.getByTestId('report-publish').click();
    await expect(status).toHaveAttribute('data-changed', 'false');
    await visitor.reload();
    await expect(visitor.getByText('게시한 총평이에요.').first()).toBeAttached();

    // 임시저장을 기다리지 않고 나가도 저장된다
    await summary.fill('나가기 직전의 총평');
    await page.locator('a[href="/admin/reports"]').first().click();
    await expect
      .poll(() => sql(`select content->>'summary' from public.report_drafts where report_id = '${reportId}'`))
      .toContain('나가기 직전의 총평');

    // 목록에서 초안으로 돌리면 홈에서도 사라진다
    await page.goto('/admin/reports');

    const row = page.getByTestId(`report-row-${reportId}`);

    await row.getByRole('switch').click();
    await expect(row.getByRole('switch')).not.toBeChecked();
    await expect(row.getByRole('switch')).toBeEnabled();
    await visitor.goto(reportUrl);
    await expect(statusScreen(visitor, 'page-not-found')).toBeVisible();
    await visitor.goto('/');
    await expect(sample).toHaveCount(0);

    await row.getByTestId('delete-open').click();
    await page.getByTestId('delete-confirm').click();
    await expect(row).toHaveCount(0);
  } finally {
    // 중간에 실패해도 공개된 견본이 개발 DB 의 홈에 남지 않게 한다
    sql(`delete from public.reports where title = '${title}'`);
  }
});
