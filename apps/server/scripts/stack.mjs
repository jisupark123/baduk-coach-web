#!/usr/bin/env node
/**
 * 이 체크아웃의 로컬 Supabase 스택을 다룬다. 메인과 worktree 는 프로젝트 ID·포트가 달라 스택이 서로 독립이다
 * (레포 루트의 scripts/dev/worktree-info.mjs, docs/LOCAL_DEV.md).
 *
 * 사용법 (apps/server 의 package.json 스크립트):
 *   pnpm db:start     스택을 띄우고(이미 떠 있으면 그대로) 미적용 마이그레이션을 적용한다
 *   pnpm db:stop      스택을 내린다(데이터 볼륨은 남는다)
 *   pnpm db:reset     DB 를 비우고 마이그레이션·seed 를 처음부터 다시 적용한다
 *   pnpm db:status    주소·키 출력
 *   pnpm db:destroy   스택을 내리고 데이터 볼륨까지 지운다
 *   pnpm db:images        스택이 쓰는 이미지 상태(있음/없음·전용/공유·크기)와 전용 이미지 용량 출력(읽기 전용)
 *   pnpm db:images:pull   필요한 이미지 중 없는 것을 받는다(장부가 없으면 한 번 띄워 CLI 가 받게 하고 장부를 만든다)
 *   pnpm db:images:rm [--skip-shared-check]
 *                         이 프로젝트가 새로 받은 이미지(장부의 owned)만 지운다. 다른 프로젝트와 함께 쓰는 이미지는 지우지 않는다
 *                         (안전장치는 images.mjs 의 planRemoval). 데이터 볼륨은 건드리지 않는다
 *   pnpm db:migrate             이 체크아웃의 로컬 스택에 미적용 마이그레이션을 적용한다(`migration up --local`)
 *   pnpm db:migrate new <이름>  새 마이그레이션 파일을 만든다(`migration new`). 적용은 이어서 `pnpm db:migrate`
 *   pnpm supabase <인자...>   이 체크아웃의 프로젝트 ID·포트를 실어 Supabase CLI 를 그대로 부른다
 *                             (예: `pnpm supabase migration new add_x`, `pnpm supabase gen types --local`)
 *                             `db push`는 막는다 — 운영 적용은 `pnpm db:migrate:prod`(migrate-prod.mjs)로만 한다
 *
 * worktree 에서는 `supabase`를 직접 부르지 않는다 — config.toml 의 project_id 는 메인 것이라, 오버라이드 없이 부르면
 * 메인 스택을 건드린다(`supabase db reset`이면 메인 DB 가 지워진다). `pnpm supabase ...`·`pnpm db:*`는 항상 자기 스택을 본다.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { stackEnv, supabaseBin, supabaseCwd } from '../../../scripts/dev/local-env.mjs';
import { assertSharedHost } from '../../../scripts/dev/shared-host.mjs';
import {
  dockerLines,
  requireContext,
  SERVER_DIR,
  WORKTREE_PROJECT_PREFIX,
} from '../../../scripts/dev/worktree-info.mjs';

import { createFail } from './cli.mjs';
import {
  formatBytes,
  imageDetails,
  ledgerPath,
  listContainers,
  listVolumes,
  localImages,
  missingImages,
  nextOwned,
  planRemoval,
  readLedger,
  stackImages,
  writeLedger,
} from './images.mjs';
import { isDbPush } from './migrate.mjs';

/**
 * 동시에 띄워 둘 worktree 스택 수 상한. 스택 하나가 Docker 메모리를 약 850MB 쓰고 Docker VM 메모리는 4GB 안팎이다. `WT_MAX_RUNNING`으로 바꿀 수 있다.
 */
const DEFAULT_MAX_RUNNING = 2;

const fail = createFail('[stack]');

const ctx = requireContext();
const env = { ...process.env, ...stackEnv(ctx) };

function supabase(args, { check = true } = {}) {
  // stderr 로 낸다 — `pnpm --silent supabase gen types --local > 파일`처럼 stdout 을 받아 쓰는 경우에 섞이지 않게
  console.error(`\n$ supabase ${args.join(' ')}  (${ctx.projectId})`);

  const { status } = spawnSync(supabaseBin(ctx), args, { cwd: supabaseCwd(ctx), stdio: 'inherit', env });

  if (check && status !== 0) process.exit(status ?? 1);

  return status === 0;
}

function requireDocker() {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
  } catch {
    fail('Docker 가 실행 중이 아닙니다. Docker Desktop 을 먼저 띄우세요.');
  }
}

/** 떠 있는 worktree 스택의 프로젝트 ID 목록(DB 컨테이너 기준) */
function runningWorktreeProjects() {
  return dockerLines(['ps', '--filter', `name=supabase_db_${WORKTREE_PROJECT_PREFIX}`, '--format', '{{.Names}}']).map(
    (name) => name.slice('supabase_db_'.length),
  );
}

/** 이미 떠 있는 다른 worktree 스택 수가 상한이면 멈춘다. */
function checkRunningLimit() {
  if (ctx.isMain) return;

  const max = Number(process.env.WT_MAX_RUNNING ?? DEFAULT_MAX_RUNNING);
  const others = runningWorktreeProjects().filter((id) => id !== ctx.projectId);

  if (others.length >= max) {
    fail(
      `다른 worktree 스택이 이미 ${others.length}개 떠 있습니다(상한 ${max}): ${others.join(', ')}\n` +
        '        안 쓰는 worktree 에서 `pnpm db:stop`으로 내리거나 WT_MAX_RUNNING 을 올리세요.',
    );
  }
}

/**
 * worktree 가 메인과 같은 서비스 이미지 버전을 쓰게 한다 — 메인의 `supabase/.temp/*-version` 파일을 worktree 로 맞춘다.
 * 이 파일들은 `supabase link`가 운영 프로젝트 버전으로 적어 두는 것이고, CLI 는 로컬 스택도 그 버전의 이미지로 띄운다.
 * worktree 에는 `.temp`가 없어 그대로 두면 CLI 기본 버전(다른 태그)을 새로 내려받는다 — 스택마다 이미지가 수 GB 씩 늘어
 * Docker 디스크가 가득 찬다(apps/web/docs/KNOWN_ISSUES.md). 버전 파일만 옮기므로 worktree 가 운영 프로젝트에 link 되지는 않는다.
 */
function syncPinnedVersions() {
  if (ctx.isMain) return;

  const from = join(ctx.mainRoot, SERVER_DIR, 'supabase/.temp');
  const to = join(ctx.root, SERVER_DIR, 'supabase/.temp');
  const isVersion = (name) => name.endsWith('-version');
  const wanted = existsSync(from) ? readdirSync(from).filter(isVersion) : [];

  mkdirSync(to, { recursive: true });
  // 메인에서 사라진 버전 파일(rest-version 을 치운 경우 등)은 worktree 에서도 지운다
  for (const name of readdirSync(to).filter(isVersion)) if (!wanted.includes(name)) rmSync(join(to, name));
  for (const name of wanted) copyFileSync(join(from, name), join(to, name));
}

/**
 * `supabase link`가 남긴 `supabase/.temp/rest-version`의 PostgREST 이미지가 레지스트리에 없으면 그 파일을 치운다.
 * CLI 는 이 파일의 버전으로 이미지를 받는데, 운영 프로젝트가 아직 공개되지 않은 태그를 쓰면 `supabase start`가 실패한다
 * (apps/web/docs/KNOWN_ISSUES.md). 파일이 없으면 CLI 기본 버전을 쓴다. `supabase link`를 다시 하면 파일이 돌아온다.
 */
function dropUnavailableRestVersion() {
  const file = join(ctx.root, SERVER_DIR, 'supabase/.temp/rest-version');

  if (!existsSync(file)) return;

  const version = readFileSync(file, 'utf8').trim();
  const image = `public.ecr.aws/supabase/postgrest:${version}`;

  if (spawnSync('docker', ['image', 'inspect', image], { stdio: 'ignore' }).status === 0) return;

  const probe = spawnSync('docker', ['manifest', 'inspect', image], { encoding: 'utf8', timeout: 30_000 });

  // 네트워크 오류 등은 건드리지 않는다 — 태그가 없다고 확인된 경우에만 치운다
  if (probe.status === 0 || !/not found|no such manifest/i.test(probe.stderr ?? '')) return;

  renameSync(file, `${file}.unavailable`);
  console.warn(
    `[stack] PostgREST ${version} 이미지가 레지스트리에 없어 supabase/.temp/rest-version 을 rest-version.unavailable 로 치웠습니다` +
      '(CLI 기본 버전으로 띄웁니다).',
  );
}

const LEDGER = ledgerPath(ctx);

/**
 * 필요한 이미지가 로컬에 없으면 기동하지 않고 멈춘다 — CLI 가 수 GB 를 말없이 받지 않게, 받는 것은 `pnpm db:images:pull`로만 한다.
 * 장부가 없으면(처음 쓰는 머신) 필요한 목록을 알 수 없으므로 마찬가지로 멈춘다. 이 체크아웃의 스택이 이미 떠 있으면 이미지가 있다는
 * 뜻이므로 검사하지 않는다.
 */
function checkRequiredImages() {
  if (stackImages(ctx.projectId).length) return;

  const { required } = readLedger(LEDGER);

  if (!required.length) {
    fail(
      `필요한 이미지 목록(장부 ${LEDGER})이 없어 이미지가 있는지 확인할 수 없습니다.\n` +
        '        `pnpm db:images:pull`로 이미지를 받은 뒤 다시 실행하세요(docs/LOCAL_DEV.md).',
    );
  }

  const missing = missingImages(required, localImages());

  if (missing.length) {
    fail(
      `필요한 이미지 ${missing.length}개가 로컬에 없습니다:\n` +
        missing.map((ref) => `          - ${ref}\n`).join('') +
        '        `pnpm db:images:pull`로 받은 뒤 다시 실행하세요(docs/LOCAL_DEV.md).',
    );
  }
}

/**
 * 기동에 성공한 뒤 장부를 갱신한다. required 는 지금 스택 컨테이너들이 쓰는 이미지, owned 에는 기동 직전(before)에 없다가
 * 생긴 이미지(버전이 바뀌어 CLI 가 새로 받은 것)를 더한다.
 */
function recordStackImages(before) {
  const required = stackImages(ctx.projectId);

  // 컨테이너를 못 찾으면 장부를 비우지 않고 그대로 둔다
  if (!required.length) {
    console.warn('[stack] 스택 컨테이너의 이미지를 확인하지 못해 이미지 장부를 갱신하지 않았습니다.');

    return;
  }

  const ledger = readLedger(LEDGER);
  const owned = nextOwned({ owned: ledger.owned, before, after: localImages(), required });
  const added = owned.filter((ref) => !ledger.owned.includes(ref));

  writeLedger(LEDGER, { required, owned });

  if (added.length) {
    console.warn(
      `[stack] 새로 받은 이미지 ${added.length}개를 이 프로젝트 전용으로 장부에 기록했습니다(\`pnpm db:images\`로 확인): ${added.join(', ')}`,
    );
  }
}

/**
 * @param {{ skipImageCheck?: boolean }} [options] skipImageCheck: 이미지 검사 없이 기동한다(CLI 가 없는 이미지를 받는다).
 *   `pnpm db:images:pull`이 장부가 없을 때만 쓰는 내부 경로다.
 */
function start({ skipImageCheck = false } = {}) {
  assertSharedHost('stack');
  requireDocker();
  checkRunningLimit();
  syncPinnedVersions();
  dropUnavailableRestVersion();
  if (!skipImageCheck) checkRequiredImages();
  // Studio 가 마운트하는 폴더. 없으면 Docker 가 만들다가 chown 에 실패해 첫 기동이 깨진다(apps/web/docs/KNOWN_ISSUES.md).
  mkdirSync(join(ctx.root, SERVER_DIR, 'supabase/snippets'), { recursive: true });

  if (!env.SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED) {
    console.warn(
      '[stack] apps/server/.env.local 에 SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID·SECRET 이 없어 로컬에서는 Google 로그인이 동작하지 않습니다' +
        '(게스트 로그인만 가능, docs/LOCAL_DEV.md §5).',
    );
  }

  const before = localImages();

  // 이미 떠 있으면 CLI 가 아무것도 하지 않는다 — config.toml·env 변경은 db:stop 후 다시 띄워야 반영된다.
  supabase(['start']);
  recordStackImages(before);

  // 새 볼륨이면 start 가 마이그레이션을 모두 적용한다. 볼륨이 남아 있던 스택은 그 뒤에 생긴 마이그레이션만 여기서 적용된다.
  if (!supabase(['migration', 'up', '--local'], { check: false })) {
    console.warn(
      '[stack] 미적용 마이그레이션을 적용하지 못했습니다. 이미 적용한 마이그레이션 파일을 고쳤거나 브랜치를 바꿨다면 ' +
        '`pnpm db:reset`으로 처음부터 다시 적용하세요.',
    );
  }
}

/** `pnpm db:migrate [new <이름>]` — 로컬 스택 전용. 운영은 migrate-prod.mjs. */
function migrate(args) {
  const [sub, name, ...extra] = args;

  if (sub === 'new') {
    if (!name) fail('사용법: pnpm db:migrate new <이름>');
    supabase(['migration', 'new', name, ...extra]);
    console.log('[stack] SQL 을 채운 뒤 `pnpm db:migrate`로 로컬 스택에 적용하세요.');
    return;
  }

  if (sub) fail('사용법: pnpm db:migrate | pnpm db:migrate new <이름>');

  requireDocker();

  if (!supabase(['migration', 'up', '--local'], { check: false })) {
    fail(
      '미적용 마이그레이션을 적용하지 못했습니다. 스택이 떠 있는지(`pnpm db:start`) 확인하고, 이미 적용한 마이그레이션 파일을 ' +
        '고쳤거나 브랜치를 바꿨다면 `pnpm db:reset`으로 처음부터 다시 적용하세요.',
    );
  }
}

/** `pnpm db:images` — 읽기 전용. 장부·이미지를 바꾸지 않는다. */
function imagesStatus() {
  requireDocker();

  if (!existsSync(LEDGER)) {
    console.log(
      `[stack] 이미지 장부(${LEDGER})가 없습니다. \`pnpm db:start\`가 성공하거나 \`pnpm db:images:pull\`을 하면 만들어집니다.`,
    );

    return;
  }

  const { required, owned } = readLedger(LEDGER);
  const local = new Set(localImages());
  const extra = owned.filter((ref) => !required.includes(ref));
  const details = imageDetails([...required, ...extra].filter((ref) => local.has(ref)));
  const width = Math.max(10, ...[...required, ...extra].map((ref) => ref.length));
  const row = (ref) =>
    `  ${ref.padEnd(width)}  ${local.has(ref) ? '있음' : '없음'}  ${owned.includes(ref) ? '전용' : '공유'}  ${
      details[ref] ? formatBytes(details[ref].size) : '-'
    }`;

  console.log(`[stack] 스택이 쓰는 이미지 (장부 ${LEDGER})\n`);
  console.log(`  ${'이미지'.padEnd(width - 3)}  상태  구분  크기`);
  for (const ref of required) console.log(row(ref));

  if (extra.length) {
    console.log('\n  지금 스택은 쓰지 않는 전용 이미지(이전 버전 등):');
    for (const ref of extra) console.log(row(ref));
  }

  const ownedLocal = owned.filter((ref) => details[ref]);
  const total = ownedLocal.reduce((sum, ref) => sum + details[ref].size, 0);
  const missing = missingImages(required, [...local]);

  console.log(
    `\n  전용 = 이 프로젝트가 새로 받은 이미지(\`pnpm db:images:rm\` 대상), 공유 = 받기 전부터 있던 이미지(지우지 않음)\n` +
      `  전용 이미지 ${ownedLocal.length}개, ${formatBytes(total)} (내려받는 압축 크기 — 디스크에서는 압축을 푼 분량까지 차지해 지우면 이보다 몇 배 더 확보된다)`,
  );

  if (missing.length) console.log(`  없는 이미지 ${missing.length}개 — \`pnpm db:images:pull\`로 받으세요.`);
}

/** `pnpm db:images:pull` — 필요한 이미지 중 없는 것을 받는다. 받기 전에 없던 이미지만 owned 에 더한다. */
function imagesPull() {
  requireDocker();

  const ledger = readLedger(LEDGER);

  // 장부가 없으면 필요한 목록을 모른다 — 검사 없이 한 번 띄워 CLI 가 받게 하고(장부도 그때 만들어진다), 이 호출이 띄운 스택은 내린다
  if (!ledger.required.length) {
    const wasRunning = stackImages(ctx.projectId).length > 0;

    console.log('[stack] 이미지 장부가 없어 스택을 한 번 띄워 필요한 이미지를 받습니다(Supabase CLI 가 받습니다).');
    start({ skipImageCheck: true });

    if (!wasRunning) supabase(['stop']);

    const after = readLedger(LEDGER);

    console.log(
      `\n[stack] 필요한 이미지 ${after.required.length}개를 장부에 기록했습니다(전용 ${after.owned.length}개). \`pnpm db:images\`로 확인하세요.`,
    );

    return;
  }

  const before = localImages();
  const missing = missingImages(ledger.required, before);

  if (!missing.length) {
    console.log(`[stack] 필요한 이미지 ${ledger.required.length}개가 모두 있습니다.`);

    return;
  }

  const failed = [];

  for (const ref of missing) {
    console.log(`\n$ docker pull ${ref}`);
    if (spawnSync('docker', ['pull', ref], { stdio: 'inherit' }).status !== 0) failed.push(ref);
  }

  const owned = nextOwned({ owned: ledger.owned, before, after: localImages(), required: ledger.required });

  writeLedger(LEDGER, { required: ledger.required, owned });

  console.log(`\n[stack] ${missing.length - failed.length}/${missing.length}개를 받았습니다.`);

  if (failed.length) fail(`받지 못한 이미지:\n${failed.map((ref) => `          - ${ref}`).join('\n')}`);
}

/** `pnpm db:images:rm [--skip-shared-check]` — 이 프로젝트가 새로 받은 이미지만 지운다. 안전장치는 images.mjs 의 planRemoval. */
function imagesRm(args) {
  const skipSharedCheck = args.includes('--skip-shared-check');
  const unknown = args.filter((arg) => arg !== '--skip-shared-check');

  if (unknown.length) fail(`알 수 없는 인자: ${unknown.join(' ')} (사용법: pnpm db:images:rm [--skip-shared-check])`);

  requireDocker();

  const { owned } = readLedger(LEDGER);
  const local = localImages();
  const details = imageDetails(owned.filter((ref) => local.includes(ref)));
  const localIds = Object.fromEntries(Object.entries(details).map(([ref, { id }]) => [ref, id]));
  const plan = planRemoval({
    owned,
    local,
    localIds,
    containers: listContainers(),
    volumes: listVolumes(),
    skipSharedCheck,
  });

  if (plan.blocked?.kind === 'own-stack') {
    fail(
      '이 프로젝트의 스택 컨테이너가 남아 있어 이미지를 지우지 않습니다:\n' +
        plan.blocked.stacks
          .map((s) => `          - ${s.project} (${s.running ? '떠 있음' : '멈춤'}, 컨테이너 ${s.containers.length}개)\n`)
          .join('') +
        '        그 체크아웃에서 `pnpm db:stop`으로 내린 뒤 다시 실행하세요(데이터 볼륨은 남습니다).',
    );
  }

  if (plan.blocked?.kind === 'unverifiable-project') {
    fail(
      '다른 Supabase 프로젝트의 흔적(컨테이너·볼륨)이 있는데 그 프로젝트의 컨테이너가 떠 있지 않아, 그 프로젝트가 어떤 이미지를 쓰는지\n' +
        '        확인할 수 없습니다. 이미지를 지우지 않습니다:\n' +
        plan.blocked.projects.map((p) => `          - ${p}\n`).join('') +
        '        그 스택을 띄운 뒤 다시 실행하거나 `--skip-shared-check`를 붙이세요\n' +
        '        (`pnpm db:images:rm --skip-shared-check`, 그래도 장부의 전용 이미지·다른 컨테이너가 쓰지 않는 이미지만 지웁니다).',
    );
  }

  for (const { image, users } of plan.skipped) {
    console.log(`[stack] 건너뜀 ${image} — 다른 컨테이너가 쓰고 있습니다: ${users.join(', ')}`);
  }

  if (!plan.targets.length) {
    console.log(
      owned.length
        ? '[stack] 지울 전용 이미지가 없습니다.'
        : '[stack] 지울 전용 이미지가 없습니다(장부에 이 프로젝트가 새로 받은 이미지가 없습니다).',
    );

    return;
  }

  const removed = [];
  const failed = [];

  for (const ref of plan.targets) {
    console.log(`\n$ docker rmi ${ref}`);
    // -f 없이 부른다 — 쓰는 컨테이너가 있으면 Docker 가 거부한다
    if (spawnSync('docker', ['rmi', ref], { stdio: 'inherit' }).status === 0) removed.push(ref);
    else failed.push(ref);
  }

  // owned 는 그대로 둔다 — 지운 이미지도 다시 받을 때 전용으로 계속 추적하고, 실패한 이미지는 다음에 다시 지울 수 있게
  const freed = removed.reduce((sum, ref) => sum + (details[ref]?.size ?? 0), 0);

  // Docker 가 알려 주는 크기는 압축 크기다 — 실제로는 압축을 푼 분량까지 함께 비워진다
  console.log(`\n[stack] 지운 이미지 ${removed.length}개 (압축 크기 ${formatBytes(freed)}, 디스크는 이보다 몇 배 더 확보)`);
  for (const ref of removed) console.log(`          - ${ref}`);

  if (plan.skipped.length) {
    console.log(`[stack] 건너뛴 이미지 ${plan.skipped.length}개(다른 컨테이너가 사용 중)`);
    for (const { image } of plan.skipped) console.log(`          - ${image}`);
  }

  console.log('[stack] 다시 받으려면 `pnpm db:images:pull`');

  if (failed.length) fail(`지우지 못한 이미지(장부에 전용으로 남겨 둡니다):\n${failed.map((ref) => `          - ${ref}`).join('\n')}`);
}

const [command, ...rest] = process.argv.slice(2);

switch (command) {
  case 'start':
    start();
    break;
  case 'stop':
    supabase(['stop']);
    break;
  case 'reset':
    supabase(['db', 'reset']);
    break;
  case 'status':
    supabase(['status']);
    break;
  case 'destroy':
    supabase(['stop', '--no-backup']);
    break;
  case 'migrate':
    migrate(rest);
    break;
  case 'cli':
    // 로컬 스택용 SUPABASE_PROJECT_ID 가 실려 원격 명령은 어차피 실패하지만, 운영 적용 경로를 하나로 두려고 명시적으로 막는다
    if (isDbPush(rest)) fail('`db push`는 막아 두었습니다. 운영 적용은 `pnpm db:migrate:prod`, 로컬 적용은 `pnpm db:migrate`를 쓰세요.');
    supabase(rest);
    break;
  case 'images':
    imagesStatus();
    break;
  case 'images-pull':
    imagesPull();
    break;
  case 'images-rm':
    imagesRm(rest);
    break;
  default:
    fail(
      '사용법: node scripts/stack.mjs <start|stop|reset|status|destroy|migrate|images|images-pull|images-rm|cli ...> (헤더 참고)',
    );
}
