#!/usr/bin/env node
/**
 * 운영 DB 마이그레이션 — 메인 체크아웃이 link 된 운영 Supabase 프로젝트에 미적용 마이그레이션을 확인 후 적용한다.
 *
 * 왜 스크립트로 감싸는가
 * ----------------------
 * `supabase db push`를 직접 부르면 확인 없이 운영에 바로 들어가고, `pnpm supabase`를 거치면 로컬 스택용 `SUPABASE_PROJECT_ID`가
 * project ref 로 읽혀 실패한다. 그래서 `db push`는 막아 두고(stack.mjs 의 `cli`, .claude/settings.json 훅) 운영 적용은 이 스크립트로만 한다.
 *
 * 동작:
 *   1. 메인 체크아웃인지, `apps/server/supabase/.temp/project-ref`가 원격 project ref 형식인지 확인(worktree 는 link 되어 있지 않다)
 *   2. 현재 브랜치가 main 이 아니거나 apps/server/supabase/migrations 에 커밋되지 않은 변경이 있으면 경고
 *   3. Management API 로 원격 적용 이력을 읽어 미적용 마이그레이션의 SQL·확인 토큰 출력
 *      (원격에만 있는 이력이 있으면 어긋난 상태라 멈춘다)
 *   4. 'deploy' 입력 또는 `--apply=<토큰>`이 맞아야 `supabase db push --linked` 실행
 *   5. 적용 후 원격 이력을 다시 읽어 모두 들어갔는지 확인
 *
 * 토큰은 미적용 마이그레이션의 파일 이름과 SQL 로 만든다(migrate.mjs 의 planToken). 확인한 뒤 대상이 바뀌면 토큰이 맞지 않아,
 * 본 것과 다른 내용이 적용되지 않는다. 터미널 입력을 할 수 없는 에이전트는 --plan 결과를 사람에게 보여 승인받은 뒤 --apply 를 쓴다.
 *
 * `db reset`·`migration repair` 같은 이력 조작은 의도적으로 지원하지 않는다 — 운영에서는 사람이 판단해 직접 한다.
 *
 * 사용법:
 *   pnpm db:migrate:prod                  확인 후 'deploy' 입력으로 적용
 *   pnpm db:migrate:prod --plan           확인만 한다(쓰기 없음)
 *   pnpm db:migrate:prod --apply=<토큰>   --plan 으로 확인한 내용을 입력 없이 적용
 *
 * `SUPABASE_ACCESS_TOKEN`은 셸 환경변수(direnv)를 쓰고, 없으면 메인 체크아웃 레포 루트의 `.envrc`에서 읽는다.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

import { supabaseBin, supabaseCwd } from '../../../scripts/dev/local-env.mjs';
import { requireContext, SERVER_DIR } from '../../../scripts/dev/worktree-info.mjs';

import { diffMigrations, isProjectRef, planToken } from './migrate.mjs';

const MANAGEMENT_API = 'https://api.supabase.com/v1';

function fail(message) {
  console.error(`[migrate-prod] ❌ ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const isPlan = args.includes('--plan');
const applyToken = args.find((arg) => arg.startsWith('--apply='))?.slice('--apply='.length);

const ctx = requireContext();

if (!ctx.isMain) {
  fail('worktree 는 운영 프로젝트에 link 되어 있지 않습니다. 메인 체크아웃에서 실행하세요.');
}

const refFile = join(ctx.root, SERVER_DIR, 'supabase/.temp/project-ref');
const ref = existsSync(refFile) ? readFileSync(refFile, 'utf8').trim() : '';

if (!isProjectRef(ref)) {
  fail('운영 프로젝트에 link 되어 있지 않습니다. `supabase link --project-ref <ref>`로 먼저 연결하세요.');
}

/** 셸에 없으면 `.envrc`의 `export SUPABASE_ACCESS_TOKEN=...` 줄에서 읽는다(direnv 를 안 쓰는 셸·에이전트용). */
function accessToken() {
  if (process.env.SUPABASE_ACCESS_TOKEN) return process.env.SUPABASE_ACCESS_TOKEN;

  const envrc = join(ctx.root, '.envrc');
  if (!existsSync(envrc)) return null;

  const line = readFileSync(envrc, 'utf8')
    .split('\n')
    .find((l) => /^\s*(export\s+)?SUPABASE_ACCESS_TOKEN=/.test(l));

  return line ? line.replace(/^\s*(export\s+)?SUPABASE_ACCESS_TOKEN=/, '').trim().replace(/^['"]|['"]$/g, '') : null;
}

const token = accessToken();

if (!token) {
  fail('SUPABASE_ACCESS_TOKEN 이 없습니다. `.envrc`에 넣거나 셸에 export 하세요(docs/LOCAL_DEV.md §8).');
}

const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: ctx.root, encoding: 'utf8' }).trim();
const branch = git('rev-parse', '--abbrev-ref', 'HEAD');

if (branch !== 'main') {
  console.warn(`[migrate-prod] ⚠️  현재 브랜치가 '${branch}' 입니다. 보통은 main 에서 실행합니다.`);
}
if (git('status', '--porcelain', '--', `${SERVER_DIR}/supabase/migrations`)) {
  console.warn('[migrate-prod] ⚠️  apps/server/supabase/migrations 에 커밋되지 않은 변경이 있습니다.');
}

async function remoteMigrations() {
  const res = await fetch(`${MANAGEMENT_API}/projects/${ref}/database/migrations`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) fail(`원격 마이그레이션 이력을 읽지 못했습니다 (HTTP ${res.status}).`);

  return res.json();
}

function localMigrations() {
  const dir = join(ctx.root, SERVER_DIR, 'supabase/migrations');

  return readdirSync(dir)
    .filter((file) => file.endsWith('.sql'))
    .map((file) => ({ file, sql: readFileSync(join(dir, file), 'utf8') }));
}

console.log(`[migrate-prod] 대상: ${ref} (운영)\n`);

const local = localMigrations();
const { pending, remoteOnly } = diffMigrations(local, await remoteMigrations());

if (remoteOnly.length > 0) {
  console.error('[migrate-prod] 원격에만 있는 마이그레이션:');
  remoteOnly.forEach((m) => console.error(`  • ${m.version}_${m.name ?? ''}`));
  fail('로컬과 원격 이력이 어긋났습니다. 브랜치를 최신으로 맞추거나, 사람이 판단해 `supabase migration repair`로 정리하세요.');
}

if (pending.length === 0) {
  console.log('[migrate-prod] 적용할 마이그레이션이 없습니다.');
  process.exit(0);
}

for (const { file, sql } of pending) {
  console.log(`\n--- ${file} ---\n${sql}`);
}

const expected = planToken(pending);

console.log(`\n[migrate-prod] 미적용 ${pending.length}개:`);
pending.forEach((m) => console.log(`  • ${m.file}`));
console.log(`[migrate-prod] 확인 토큰: ${expected}`);

if (isPlan) process.exit(0);

if (applyToken !== undefined) {
  if (applyToken !== expected) fail('토큰이 맞지 않습니다. 대상이 바뀌었을 수 있으니 --plan 으로 다시 확인하세요.');
} else {
  if (!process.stdin.isTTY) fail('대화형 터미널이 아니면 --plan 으로 확인한 뒤 --apply=<토큰> 을 쓰세요.');

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question("\n[migrate-prod] 운영에 적용하려면 'deploy' 를 입력하세요: ");
  rl.close();

  if (answer.trim() !== 'deploy') {
    console.log('[migrate-prod] 취소했습니다.');
    process.exit(0);
  }
}

// 로컬 스택용 오버라이드(stackEnv)는 싣지 않는다 — SUPABASE_PROJECT_ID 가 있으면 CLI 가 project ref 로 읽어 실패한다.
const env = { ...process.env, SUPABASE_ACCESS_TOKEN: token };
delete env.SUPABASE_PROJECT_ID;

const { status } = spawnSync(supabaseBin(ctx), ['db', 'push', '--linked', '--yes'], {
  cwd: supabaseCwd(ctx),
  stdio: 'inherit',
  env,
});

if (status !== 0) fail(`supabase db push 가 실패했습니다 (exit ${status}).`);

const after = diffMigrations(local, await remoteMigrations());
const missing = pending.filter((m) => after.pending.some((p) => p.version === m.version));

if (missing.length > 0) {
  fail(`적용 후에도 원격 이력에 없는 마이그레이션이 있습니다: ${missing.map((m) => m.file).join(', ')}`);
}

console.log(`\n[migrate-prod] ✅ ${pending.length}개를 적용했습니다.`);
