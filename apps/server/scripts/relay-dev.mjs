#!/usr/bin/env node
/**
 * 커서 릴레이 서버(src/main.ts)를 개발 모드로 띄운다 — 소스가 바뀌면 다시 시작한다(tsx watch).
 * 이 체크아웃의 로컬 Supabase 스택 주소·키와 웹 origin 을 환경변수로 넘기고(레포 루트의 scripts/dev/local-env.mjs 의 relayEnv),
 * 포트는 체크아웃별 포트 규칙의 relay 를 쓴다(scripts/dev/worktree-info.mjs, docs/LOCAL_DEV.md §3).
 *
 * 사용법 (apps/server 의 package.json 스크립트):
 *   pnpm dev          # 스택을 띄운 뒤(db:start) 릴레이를 띄운다. 레포 루트의 `pnpm dev:server`와 같다
 *   pnpm dev:relay    # 스택이 이미 떠 있을 때 릴레이만 띄운다. 레포 루트의 `pnpm dev`가 웹과 함께 이것을 부른다
 */
import { spawn } from 'node:child_process';
import { join } from 'node:path';

import { readStackStatus, relayEnv } from '../../../scripts/dev/local-env.mjs';
import { requireContext, SERVER_DIR } from '../../../scripts/dev/worktree-info.mjs';

import { createFail } from './cli.mjs';

const fail = createFail('[relay]');
const ctx = requireContext();
const status = readStackStatus(ctx);

if (!status) fail('로컬 Supabase 스택이 내려가 있습니다. apps/server 에서 `pnpm db:start`로 먼저 띄우세요.');

// TAILSCALE_WEB_ORIGIN: 레포 루트의 `pnpm dev -- --tailscale`이 넘긴다
const env = relayEnv(ctx, status, process.env.TAILSCALE_WEB_ORIGIN);
const serverRoot = join(ctx.root, SERVER_DIR);

// 레포 루트의 `pnpm dev`는 이 출력의 줄마다 `[relay]`를 붙이므로 여기서는 접두사를 달지 않는다
console.log(`커서 릴레이 ws://localhost:${env.PORT}/cursor (Supabase ${env.SUPABASE_URL}, origin ${env.ALLOWED_ORIGINS})`);

// tsx watch: 소스가 바뀌면 서버 프로세스를 다시 띄운다. 서버가 죽어도 tsx 는 남아 다음 변경을 기다린다
const child = spawn(join(serverRoot, 'node_modules/.bin/tsx'), ['watch', '--clear-screen=false', 'src/main.ts'], {
  cwd: serverRoot,
  env: { ...process.env, ...env },
  stdio: 'inherit',
});

// 신호는 자식에게 넘기고 자식이 끝나면 같은 코드로 끝난다(같은 프로세스 그룹이면 자식도 신호를 직접 받는다)
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal));
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
