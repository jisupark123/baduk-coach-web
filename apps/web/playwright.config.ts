import { defineConfig } from '@playwright/test';

import { requireContext } from '../../scripts/dev/worktree-info.mjs';

/** 이 체크아웃(메인·worktree)의 웹 포트 — 하드코딩하지 않아 worktree 에서도 그대로 돈다(레포 루트의 docs/LOCAL_DEV.md §3) */
const { ports, root } = requireContext();

// requireContext 가 전용 개발 환경이 없는 worktree 에서는 먼저 끝낸다 — 여기서는 타입만 좁힌다
if (!ports) throw new Error('이 체크아웃의 포트를 알 수 없습니다.');

const baseURL = `http://localhost:${ports.web}`;

/**
 * 복기방 e2e — `pnpm dev`(로컬 Supabase 스택 + Next)에 붙는다(docs/QA.md).
 *
 * - 파일 이름은 `*.e2e.ts`다. `*.spec.ts`는 Vitest 가 가져간다.
 * - 워커는 하나다: 같은 머신에서 Docker 스택을 함께 쓰고, 로컬 GoTrue 의 로그인·익명 가입 리밋을 나눠 쓴다(docs/QA.md §5).
 * - 브라우저는 설치된 Chrome 을 쓴다 — Playwright 브라우저를 따로 내려받지 않는다. Chrome 이 없는 머신에서는 `E2E_BROWSER=chromium`으로
 *   Playwright 의 창 없는 Chromium 을 쓴다(docs/QA.md §2).
 * - 서버는 저장소 루트의 `pnpm dev`다. 이미 떠 있으면 그대로 쓴다 — QA 로그인(`QA_LOGIN=1`)은 `pnpm dev`가 띄운 서버에만 열린다.
 */
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  outputDir: './e2e/.results/artifacts',
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { outputFolder: './e2e/.results/report', open: 'never' }]],
  webServer: {
    command: 'pnpm dev',
    // `pnpm dev`(로컬 스택 + Next)는 저장소 루트의 스크립트다 — 웹 패키지에는 없다
    cwd: root,
    url: baseURL,
    reuseExistingServer: true,
    // 끝낼 때 SIGTERM 을 보내 dev.mjs 가 스스로 정리하게 한다. 기본값(SIGKILL)이면 dev.mjs 가 별도 프로세스 그룹으로 띄운
    // next 가 고아로 남고, 그 프로세스가 출력 파이프를 잡고 있어 Playwright 가 끝나지 않는다.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 15_000 },
    // 스택을 처음 띄우면 이미지 준비·마이그레이션까지 몇 분 걸린다
    timeout: 5 * 60_000,
  },
  use: {
    baseURL,
    ...(process.env.E2E_BROWSER === 'chromium' ? {} : { channel: 'chrome' }),
    viewport: { width: 1440, height: 900 },
    locale: 'ko-KR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
