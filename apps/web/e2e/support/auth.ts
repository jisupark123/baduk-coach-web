import type { Page } from '@playwright/test';

/** 방을 만드는 쪽 QA 계정. 참가자 쪽은 다른 이름을 쓴다(fixtures.ts) */
export const OWNER = 'owner';

/**
 * QA 로그인 — 사람·에이전트와 같은 주소(`/auth/qa-login`)를 연다. 세션 쿠키를 받고 `next`로 돌아간다.
 * 계정은 `qa-<name>@next-hansu.test`, 닉네임은 `QA <name>`이다(src/features/auth/qa-login.ts).
 */
export async function qaLogin(page: Page, name: string, next = '/') {
  const response = await page.goto(`/auth/qa-login?as=${name}&next=${encodeURIComponent(next)}`);

  // 차단되면 리다이렉트 없이 404 가 그대로 남는다
  if (new URL(page.url()).pathname === '/auth/qa-login') {
    throw new Error(
      `QA 로그인 실패(${response?.status()}). 3100 등 웹 포트의 서버가 \`pnpm dev\`가 띄운 것(QA_LOGIN=1)인지 확인하세요 — ` +
        `\`pnpm dev:remote\`나 예전에 띄운 서버면 내리고 레포 루트에서 \`pnpm dev\`로 다시 띄웁니다.`,
    );
  }
}
