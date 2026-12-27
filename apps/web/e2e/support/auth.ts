import type { Page } from '@playwright/test';

import { sql } from './db';

/** 방을 만드는 쪽 QA 계정. 참가자 쪽은 다른 이름을 쓴다(fixtures.ts) */
export const OWNER = 'owner';
/** 관리자 QA 계정 */
const ADMIN = 'admin';

/**
 * QA 로그인 — 사람·에이전트와 같은 주소(`/auth/qa-login`)를 연다. 로그인하고 `next`로 돌아간다.
 * 계정은 `qa-<name>@next-hansu.test`, 닉네임은 `QA <name>`이다(src/features/auth/qa-login.ts).
 */
export async function qaLogin(page: Page, name: string, next = '/') {
  await page.goto(`/auth/qa-login?as=${name}&next=${encodeURIComponent(next)}`);

  // 차단되거나 실패하면 이동하지 않고 그대로 남는다
  try {
    await page.waitForURL((url) => url.pathname !== '/auth/qa-login', { timeout: 15_000 });
  } catch {
    const reason = await page.getByTestId('qa-login-error').or(page.getByTestId('page-not-found')).textContent();

    throw new Error(
      `QA 로그인 실패(${reason}). 3100 등 웹 포트의 서버가 \`pnpm dev\`가 띄운 것(QA_LOGIN=1)인지 확인하세요 — ` +
        `\`pnpm dev:remote\`나 예전에 띄운 서버면 내리고 레포 루트에서 \`pnpm dev\`로 다시 띄웁니다.`,
    );
  }
}

function grantAdmin(name: string) {
  sql(
    `insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'qa-${name}@next-hansu.test' on conflict do nothing`,
  );
}

/** `run`이 도는 동안만 QA 계정에 관리자 역할을 준다. 실패해도 역할을 되돌린다 */
export async function withAdminRole(name: string, run: () => Promise<void>) {
  grantAdmin(name);

  try {
    await run();
  } finally {
    sql(
      `delete from public.user_roles where role = 'admin' and user_id = (select id from auth.users where email = 'qa-${name}@next-hansu.test')`,
    );
  }
}

/** 관리자 역할을 가진 QA 계정. 역할은 화면으로 줄 수 없어 DB 에 넣는다 */
export async function qaLoginAsAdmin(page: Page, next = '/') {
  await qaLogin(page, ADMIN);
  grantAdmin(ADMIN);
  await page.goto(next);
}
