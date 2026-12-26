// 판정: 관리자가 기보로 견본 리포트를 만들어 공개하면 방문자가 홈에서 열어 볼 수 있는가, 초안은 다른 사람에게 막히는가 (docs/QA.md §3 시나리오 9)
import { qaLoginAsAdmin } from './support/auth';
import { clickPoint, expectSequence, moveSequence } from './support/board';
import { sql } from './support/db';
import { expect, test } from './support/fixtures';

const SIZE = 9;
// 원본 파일의 주석과 이름은 공개되면 안 된다 — 이름은 칸으로만 옮기고, 주석은 버린다
const SGF = `(;GM[1]FF[4]SZ[${SIZE}]PB[흑번 학생]PW[백번 상대]RE[W+R]C[비공개 메모];B[cc];W[gg];B[cg];W[gc])`;

test('관리자가 만든 리포트는 공개한 동안에만 방문자에게 보인다', async ({ newVisitor }) => {
  const page = await newVisitor();
  const title = `e2e 견본 ${Date.now()}`;

  try {
    await qaLoginAsAdmin(page, '/admin/reports');
    await page
      .getByLabel('기보 파일')
      .setInputFiles({ name: `${title}.sgf`, mimeType: 'application/x-go-sgf', buffer: Buffer.from(SGF) });
    await page.waitForURL(/\/admin\/reports\/[0-9a-f-]{36}$/);

    const reportPath = new URL(page.url()).pathname.replace('/admin', '');

    await expect(page.getByLabel('제목', { exact: true })).toHaveValue(title);
    await expect(page.getByLabel('흑', { exact: true })).toHaveValue('흑번 학생');

    // 다 채우지 않으면 공개되지 않는다
    await page.getByRole('button', { name: '홈에 공개하기' }).click();
    await expect(page.getByText(/공개하려면 더 채워 주세요/)).toBeVisible();

    await moveSequence(page, '마지막으로');
    await expectSequence(page, 4, 4);
    await moveSequence(page, '한 수 뒤로');
    await expectSequence(page, 3, 4);
    await page.getByRole('button', { name: '이 장면 넣기' }).click();
    await page.getByLabel('장면 1 제목').fill('급한 자리');
    await page.getByLabel('장면 1 설명').fill('여기가 급했어요.');

    // 실전 3수 대신 두는 참고도 — 돌이 있는 자리는 놓이지 않는다
    await page.getByRole('button', { name: '이 수 대신' }).click();
    await clickPoint(page, 6, 2, SIZE);
    await expect(page.getByTestId('variation-count')).toHaveText('1수');
    await clickPoint(page, 2, 2, SIZE);
    await clickPoint(page, 2, 6, SIZE);
    await expect(page.getByTestId('variation-count')).toHaveText('2수');
    await page.getByRole('button', { name: '다 놓았어요' }).click();

    await page.getByLabel('총평').fill('총평이에요.');
    await page.getByLabel('공부 방향').fill('사활을 풀어 보세요.');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByText('초안 · 저장됨')).toBeVisible();

    // 초안은 방문자에게 없는 페이지다
    const visitor = await newVisitor();

    expect((await visitor.goto(reportPath))?.status()).toBe(404);

    await page.getByRole('button', { name: '홈에 공개하기' }).click();
    await expect(page.getByText('공개 중 · 저장됨')).toBeVisible();

    await visitor.goto('/');
    // 견본을 고르면 장면과 참고도를 미리 보고, 전체 보기로 리포트를 연다
    await visitor.getByRole('button', { name: title }).click();
    await expect(visitor.getByText('여기가 급했어요.')).toBeVisible();
    await expect(visitor.getByRole('img', { name: '급한 자리의 참고도, 2수' })).toBeVisible();
    await visitor.getByRole('link', { name: `${title} 리포트 전체 보기` }).click();
    await expect(visitor.getByRole('heading', { name: title })).toBeVisible();
    // 첫 장의 하이라이트에서 장면으로, 책갈피로 총평까지 넘긴다
    await visitor.getByRole('button', { name: '급한 자리' }).click();
    await expect(visitor.getByRole('heading', { name: '급한 자리' })).toBeVisible();
    await expect(visitor.getByRole('img', { name: '급한 자리의 참고도 1, 2수' })).toBeVisible();
    await visitor.getByRole('navigation', { name: '책갈피' }).getByRole('button', { name: '총평' }).click();
    await expect(visitor.getByText('총평이에요.')).toBeVisible();
    // 방향키와 버튼으로도 넘긴다
    await visitor.keyboard.press('ArrowLeft');
    await expect(visitor.getByRole('heading', { name: '급한 자리' })).toBeVisible();
    await visitor.getByRole('button', { name: '다음 장' }).click();
    await expect(visitor.getByRole('button', { name: '다음 장' })).toBeDisabled();
    await expect(visitor.getByText('사활을 풀어 보세요.')).toBeVisible();
    expect(await visitor.content()).not.toContain('비공개 메모');

    // 목록에서 초안으로 돌리면 홈에서도 사라진다
    await page.goto('/admin/reports');
    await page.getByRole('switch', { name: `${title} 홈에 공개` }).click();
    await expect(page.getByRole('switch', { name: `${title} 홈에 공개` })).not.toBeChecked();
    await expect(page.getByRole('switch', { name: `${title} 홈에 공개` })).toBeEnabled();
    expect((await visitor.goto(reportPath))?.status()).toBe(404);
    await visitor.goto('/');
    await expect(visitor.getByRole('button', { name: title })).toHaveCount(0);

    await page.getByRole('button', { name: `${title} 삭제` }).click();
    await page.getByRole('dialog').getByRole('button', { name: '삭제' }).click();
    await expect(page.getByRole('link', { name: title })).toHaveCount(0);
  } finally {
    // 중간에 실패해도 공개된 견본이 개발 DB 의 홈에 남지 않게 한다
    sql(`delete from public.reports where title = '${title}'`);
  }
});
