#!/usr/bin/env node
/**
 * 병렬 작업용 git worktree 를 만들고, 바로 작업·검사할 수 있는 상태까지 준비한다.
 *
 * 사용법:
 *   pnpm -w wt new <branch>                     # 브랜치 worktree 생성 + 로컬 파일 연결 + 전용 개발 환경 + 설치
 *   pnpm -w wt new <branch> --base <ref>        # 새 브랜치의 시작점 지정 (기본 main)
 *   pnpm -w wt new <branch> --no-install        # 설치 생략
 *   pnpm -w wt new <branch> --no-env            # 전용 개발 환경(포트·Supabase 스택)을 두지 않는다(그 worktree 에서는 `pnpm dev`를 못 쓴다)
 *   pnpm -w wt ls                               # worktree 목록 (slot·포트·스택)
 *   pnpm -w wt rm <branch|경로> [--force]       # worktree 제거 + 전용 스택(컨테이너·볼륨) 정리 (브랜치는 남긴다)
 *   pnpm -w wt enable [branch|경로]             # 전용 개발 환경을 붙이거나 env 오버라이드를 다시 만든다 (기본: 현재 worktree)
 *   pnpm -w wt gc                               # 어느 worktree 에도 속하지 않는 worktree 스택(컨테이너·볼륨) 정리
 *
 * Claude Code 훅 전용 (.claude/settings.json 의 WorktreeCreate·WorktreeRemove 가 부른다):
 *   node scripts/dev/worktree.mjs hook-create   # stdin JSON 의 name 으로 생성, stdout 에 경로
 *   node scripts/dev/worktree.mjs hook-remove   # stdin JSON 의 worktree_path 를 제거
 *
 * 브랜치가 로컬에 있으면 그대로, origin 에만 있으면 추적 브랜치로, 둘 다 없으면 --base 에서 새로 만든다.
 * worktree 는 메인 worktree 옆 `<메인 폴더명>.worktrees/<브랜치>`에 둔다(`/`는 `-`로 바꾼다).
 * 레포 안에 두지 않는 이유: tsc·eslint·vitest·Next 가 메인 레포를 훑을 때 worktree 의 파일까지 잡힌다.
 * 위치를 바꾸려면 WORKTREE_ROOT 환경변수를 준다.
 *
 * node_modules 는 공유하지 않고 worktree 마다 설치한다. pnpm 이 store 에서 APFS clone 으로 가져오므로 실제 증가량은 작다.
 *
 * gitignored 로컬 파일(프로젝트별 .env*, 에이전트 설정, temp/)은 메인 worktree 의 파일을 symlink 로 연결한다.
 * `.env*`는 프로젝트 폴더(ENV_DIRS — 웹이 읽는 apps/web/.env.local, 스택이 읽는 apps/server/.env.local)에서 찾는다.
 * 그래서 worktree 에서 고치면 메인의 파일이 바뀐다 — temp/ 의 계획 문서를 모든 worktree 가 같이 보는 것도 이 때문이다.
 * 단, worktree 전용 env 오버라이드(worktree-info.mjs 의 OVERRIDE_FILES)는 연결하지 않고 worktree 마다 실파일로 만든다.
 *
 * 전용 개발 환경(기본): worktree 마다 slot 을 하나 잡아 포트 블록과 Supabase 프로젝트 ID 를 정한다(`.worktree.json`).
 * 스택(컨테이너·볼륨)은 여기서 만들지 않는다 — 그 worktree 에서 처음 `pnpm dev`(db:start)를 할 때 뜨고, 그 브랜치의
 * 마이그레이션으로 빈 DB 를 만든다. 지울 때(rm·hook-remove)는 그 스택의 컨테이너·볼륨을 함께 지운다.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

import { stackPortEnv, supabaseBin, supabaseCwd } from './local-env.mjs';
import {
  dockerLines,
  git,
  listWorktrees,
  MAX_SLOT,
  OVERRIDE_FILES,
  portsForSlot,
  PROJECT_LABEL,
  readInfo,
  SERVER_DIR,
  slugify,
  WEB_DIR,
  WORKTREE_PROJECT_PREFIX,
  writeInfo,
} from './worktree-info.mjs';

/** 에이전트가 worktree 에서도 같은 설정으로 돌도록 연결하는 파일 (없으면 건너뛴다) */
const AGENT_FILES = ['.mcp.json', '.claude/settings.local.json'];

/** 계획 문서 등 에이전트에게 넘기는 작업 파일 폴더. 메인에 없으면 만들어서 연결한다. */
const TEMP_DIRS = ['temp'];

/**
 * gitignored `.env*`를 찾는 프로젝트 폴더(레포 루트 기준). 레포 루트의 `.envrc`는 worktree 전용 오버라이드(OVERRIDE_FILES)라
 * 여기서 찾지 않고 worktree 마다 실파일로 만든다(writeEnvrc).
 */
const ENV_DIRS = [WEB_DIR, SERVER_DIR];

/** 'pipe-to-stderr' 이면 자식 프로세스의 stdout 을 stderr 로 돌린다(훅은 stdout 을 경로 전달에만 쓴다). */
let childStdout = 'inherit';

function run(cmd, args, cwd, env = {}) {
  console.log(`\n$ ${basename(cmd)} ${args.join(' ')}`);

  const stdout = childStdout === 'pipe-to-stderr' ? process.stderr : 'inherit';
  const result = spawnSync(cmd, args, { cwd, stdio: ['ignore', stdout, 'inherit'], env: { ...process.env, ...env } });

  return result.status === 0;
}

function fail(message) {
  console.error(`[worktree] ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const positional = [];
  const flags = { base: 'main', install: true, force: false, env: true };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--base') flags.base = argv[++i];
    else if (arg === '--no-install') flags.install = false;
    else if (arg === '--force') flags.force = true;
    else if (arg === '--no-env') flags.env = false;
    else if (arg.startsWith('--')) fail(`알 수 없는 옵션: ${arg}`);
    else positional.push(arg);
  }

  return { positional, flags };
}

function refExists(ref) {
  try {
    git(['rev-parse', '--verify', '--quiet', ref]);

    return true;
  } catch {
    return false;
  }
}

function link(mainRoot, wtRoot, relPath) {
  const target = join(mainRoot, relPath);
  const linkPath = join(wtRoot, relPath);

  if (!existsSync(target)) return false;

  // lstat 으로 확인 — 깨진 symlink 도 "이미 있음"으로 본다.
  try {
    lstatSync(linkPath);
    console.log(`  건너뜀 (이미 있음): ${relPath}`);

    return false;
  } catch {
    // 없으면 아래에서 만든다.
  }

  mkdirSync(dirname(linkPath), { recursive: true });
  symlinkSync(target, linkPath);
  console.log(`  연결: ${relPath}`);

  return true;
}

function isTracked(mainRoot, relPath) {
  try {
    git(['ls-files', '--error-unmatch', relPath], { cwd: mainRoot });

    return true;
  } catch {
    return false;
  }
}

function linkLocalFiles(mainRoot, wtRoot) {
  console.log('\n로컬 파일 연결 (메인 worktree → 새 worktree):');
  for (const relPath of AGENT_FILES) link(mainRoot, wtRoot, relPath);

  for (const relPath of TEMP_DIRS) {
    mkdirSync(join(mainRoot, relPath), { recursive: true });
    link(mainRoot, wtRoot, relPath);
  }

  for (const dir of ENV_DIRS) {
    if (!existsSync(join(mainRoot, dir))) continue;

    for (const name of readdirSync(join(mainRoot, dir))) {
      const relPath = join(dir, name);

      // 추적되는 파일은 checkout 에 이미 있다. worktree 전용 오버라이드(레포 루트 기준 경로)는 연결하지 않는다.
      if (OVERRIDE_FILES.includes(relPath)) continue;
      if (name.startsWith('.env') && !isTracked(mainRoot, relPath)) link(mainRoot, wtRoot, relPath);
    }
  }
}

function install(wtRoot) {
  if (!run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], wtRoot))
    fail('pnpm install 실패. worktree 는 남아 있으니 원인을 고친 뒤 그 폴더에서 다시 설치하세요.');
}

/** slot 할당이 겹치지 않게 하는 락(메인 temp/ 의 디렉터리). 60초 넘은 락은 죽은 프로세스의 것으로 보고 지운다. */
function withSlotLock(mainRoot, fn) {
  const lock = join(mainRoot, 'temp', '.wt-slot.lock');

  mkdirSync(dirname(lock), { recursive: true });

  const deadline = Date.now() + 30_000;

  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch {
      try {
        if (Date.now() - statSync(lock).mtimeMs > 60_000) rmSync(lock, { recursive: true, force: true });
      } catch {
        // 그 사이 풀렸다 — 다시 시도한다
      }

      if (Date.now() > deadline) fail(`slot 락을 얻지 못했습니다: ${lock}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
    }
  }

  try {
    return fn();
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

/**
 * worktree 스택의 컨테이너·볼륨을 지운다(`supabase stop --no-backup`). 실패해도 멈추지 않는다(gc 로 다시 정리).
 * worktree 폴더가 이미 없어도 되도록 메인 체크아웃에서 프로젝트 ID 로 부른다.
 */
function dropResources(mainRoot, projectId) {
  // 메인 스택(접두사 없는 ID)은 어떤 경우에도 여기서 지우지 않는다
  if (!projectId?.startsWith(WORKTREE_PROJECT_PREFIX)) return;

  const bin = supabaseBin({ root: mainRoot });
  const ok = run(bin, ['stop', '--project-id', projectId, '--no-backup'], supabaseCwd({ root: mainRoot }));

  if (!ok) console.warn(`[worktree] ${projectId} 스택을 지우지 못했습니다. 나중에 \`pnpm -w wt gc\`로 정리하세요.`);
}

/**
 * worktree `.envrc`를 만든다(direnv). 메인 `.envrc`(Supabase 계정 토큰 등)를 불러온 뒤 그 worktree 의 프로젝트 ID·포트를 덮어써,
 * 셸에서 `supabase`를 직접 불러도 메인이 아니라 자기 스택을 보게 한다. direnv 가 있으면 바로 허용한다.
 */
function writeEnvrc(mainRoot, wtRoot, info) {
  const env = stackPortEnv({ projectId: info.projectId, ports: portsForSlot(info.slot) });
  const lines = [
    '# worktree 전용 오버라이드 — scripts/dev/worktree.mjs 가 생성한다. 직접 고치지 말고 `pnpm -w wt enable`로 다시 만든다.',
    '# 메인 .envrc 를 불러온 뒤 이 worktree 의 Supabase 프로젝트 ID·포트를 덮어쓴다. 규칙은 docs/LOCAL_DEV.md.',
    `source_env_if_exists ${JSON.stringify(join(mainRoot, '.envrc'))}`,
    ...Object.entries(env).map(([key, value]) => `export ${key}=${value}`),
    '',
  ];

  writeFileSync(join(wtRoot, '.envrc'), lines.join('\n'));
  // direnv 가 없으면 조용히 넘어간다 — `pnpm dev`·apps/server 의 `pnpm db:*`·`pnpm supabase`는 .envrc 없이도 같은 값을 쓴다
  spawnSync('direnv', ['allow', wtRoot], { stdio: 'ignore' });
}

/**
 * worktree 에 전용 개발 환경을 붙인다. 이미 있으면 slot·프로젝트 ID 는 그대로 두고 env 오버라이드만 다시 만든다(멱등).
 * slot 은 다른 worktree 가 쓰지 않는 가장 작은 번호, slug 는 브랜치명에서 만들되 다른 worktree 와 겹치면 slot 을 붙인다.
 */
function enableEnv(mainRoot, wtRoot, branch) {
  if (wtRoot === mainRoot) fail('메인 worktree 에는 전용 개발 환경을 붙이지 않습니다(이미 기본 스택을 씁니다).');

  let info = readInfo(wtRoot);

  if (!info) {
    info = withSlotLock(mainRoot, () => {
      const others = listWorktrees(mainRoot)
        .filter((wt) => wt.path !== wtRoot)
        .map((wt) => readInfo(wt.path))
        .filter(Boolean);
      const used = new Set(others.map((other) => other.slot));
      let slot = 1;

      while (used.has(slot)) slot++;
      if (slot > MAX_SLOT) fail(`빈 slot 이 없습니다(최대 ${MAX_SLOT}). 쓰지 않는 worktree 를 지우세요.`);

      let slug = slugify(branch);

      if (others.some((other) => other.slug === slug)) slug = `${slug}_${slot}`;

      const next = { slot, slug, projectId: `${WORKTREE_PROJECT_PREFIX}${slug}` };

      writeInfo(wtRoot, next);

      return next;
    });
    // 같은 slug 로 남은 스택(Docker 가 내려가 있을 때 지운 worktree 의 잔재)은 어느 worktree 에도 속하지 않는다
    if (stackResources().has(info.projectId)) dropResources(mainRoot, info.projectId);
  }

  writeEnvrc(mainRoot, wtRoot, info);

  const ports = portsForSlot(info.slot);

  console.log(
    `\n[worktree] 전용 개발 환경: slot ${info.slot}, 스택 ${info.projectId} (처음 \`pnpm dev\` 때 뜬다)\n` +
      `           웹 ${ports.web} · 릴레이 ${ports.relay} · Supabase ${ports.api} · DB ${ports.db} · Studio ${ports.studio} · 메일함 ${ports.mail}`,
  );

  return info;
}

/** Docker 에 남아 있는 worktree 스택의 프로젝트 ID 들(컨테이너·볼륨 라벨 기준). Docker 가 내려가 있으면 빈 집합. */
function stackResources() {
  const found = new Set();

  for (const kind of [
    ['ps', '-a'],
    ['volume', 'ls'],
  ]) {
    try {
      const ids = dockerLines([...kind, '--filter', `label=${PROJECT_LABEL}`, '--format', `{{.Label "${PROJECT_LABEL}"}}`]);

      for (const id of ids) if (id.startsWith(WORKTREE_PROJECT_PREFIX)) found.add(id);
    } catch {
      console.warn('[worktree] Docker 가 내려가 있어 스택은 확인하지 못했습니다.');

      return found;
    }
  }

  return found;
}

/** 브랜치 이름이나 경로(상대 경로는 현재 위치 기준)로 worktree 를 찾는다. 없으면 undefined. */
function matchWorktree(worktrees, key) {
  const path = isAbsolute(key) ? key : resolve(key);

  return worktrees.find((wt) => wt.branch === key || wt.path === path);
}

function findWorktree(key) {
  const [main, ...others] = listWorktrees();

  if (!key) {
    const root = git(['rev-parse', '--show-toplevel']);
    const target = others.find((wt) => wt.path === root);

    if (!target) fail('worktree 안에서 실행하거나 브랜치·경로를 주세요 (메인 worktree 는 대상이 아닙니다).');

    return { main, target };
  }

  const target = matchWorktree(others, key);

  if (!target) fail(`worktree 를 찾을 수 없습니다: ${key} (메인 worktree 는 대상이 아닙니다)`);

  return { main, target };
}

function cmdEnable(positional) {
  const { main, target } = findWorktree(positional[0]);

  enableEnv(main.path, target.path, target.branch ?? basename(target.path));
}

/** 살아 있는 worktree 에 속하지 않는 worktree 스택(컨테이너·볼륨)을 지운다. */
function cmdGc() {
  const [main, ...others] = listWorktrees();
  const live = new Set(others.map((wt) => readInfo(wt.path)?.projectId).filter(Boolean));
  const orphans = [...stackResources()].filter((id) => !live.has(id));

  if (orphans.length === 0) {
    console.log('[worktree] 정리할 것이 없습니다.');

    return;
  }

  for (const id of orphans) dropResources(main.path, id);
  console.log(`[worktree] 정리: ${orphans.join(', ')}`);
}

/** worktree 를 만들고 준비를 끝낸 뒤 그 경로를 돌려준다. */
function createWorktree(branch, flags) {
  const mainRoot = listWorktrees()[0].path;
  const wtBase = process.env.WORKTREE_ROOT ?? join(dirname(mainRoot), `${basename(mainRoot)}.worktrees`);
  const wtRoot = join(wtBase, branch.replaceAll('/', '-'));

  if (existsSync(wtRoot)) fail(`이미 있는 경로입니다: ${wtRoot}`);

  const args = ['worktree', 'add'];

  if (refExists(`refs/heads/${branch}`)) args.push(wtRoot, branch);
  else if (refExists(`refs/remotes/origin/${branch}`)) args.push('--track', '-b', branch, wtRoot, `origin/${branch}`);
  else {
    if (!refExists(flags.base)) fail(`--base 를 찾을 수 없습니다: ${flags.base}`);
    args.push('-b', branch, wtRoot, flags.base);
  }

  if (!run('git', args, mainRoot)) fail('git worktree add 실패');

  linkLocalFiles(mainRoot, wtRoot);
  if (flags.env) enableEnv(mainRoot, wtRoot, branch);
  if (flags.install) install(wtRoot);

  console.log(`\n[worktree] 준비 완료: ${wtRoot}`);

  return wtRoot;
}

function cmdNew(positional, flags) {
  const branch = positional[0];

  if (!branch) fail('브랜치 이름이 필요합니다: pnpm -w wt new <branch>');
  createWorktree(branch, flags);
}

/**
 * Claude Code WorktreeCreate 훅(.claude/settings.json). `claude --worktree`, EnterWorktree, 서브에이전트의
 * `isolation: "worktree"` 가 기본 git 처리 대신 이 함수를 거치게 해서, 수동 생성과 같은 준비(연결·설치)를 받게 한다.
 *
 * stdin 으로 `{ name, cwd }`를 받고, stdout 의 마지막 줄을 worktree 경로로 돌려준다. 그 밖의 출력은 모두 stderr 로 보낸다.
 * 브랜치는 Claude Code 기본 동작처럼 `worktree-<name>`으로 만들고, 세션이 보고 있던 커밋(cwd 의 HEAD)에서 시작한다.
 * 커밋하지 않은 변경은 따라가지 않는다.
 */
function hookCreate() {
  childStdout = 'pipe-to-stderr';
  console.log = console.error;

  const input = JSON.parse(readFileSync(0, 'utf8'));

  if (!input.name) fail('WorktreeCreate 입력에 name 이 없습니다');

  const base = git(['rev-parse', 'HEAD'], { cwd: input.cwd ?? process.cwd() });
  const wtRoot = createWorktree(`worktree-${input.name}`, { base, install: true, env: true });

  process.stdout.write(`${wtRoot}\n`);
}

/**
 * Claude Code WorktreeRemove 훅. Claude Code 가 지우기로 결정한 뒤(사용자 확인 또는 변경 없음) 호출되므로
 * 변경 사항이 있어도 지운다. 브랜치는 병합된 경우에만 지운다(`git branch -d`) — 병합 전 커밋을 잃지 않기 위해서다.
 */
function hookRemove() {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  const [main, ...others] = listWorktrees();
  const target = others.find((wt) => wt.path === input.worktree_path);

  if (!target) {
    // git 이 모르는 경로다. 이미 지워졌으면 성공, 남아 있으면 실패로 둔다(엉뚱한 폴더를 지우지 않는다).
    if (existsSync(input.worktree_path)) fail(`git worktree 가 아닙니다: ${input.worktree_path}`);

    return;
  }

  const info = readInfo(target.path);

  if (!run('git', ['worktree', 'remove', '--force', target.path], main.path)) fail('git worktree remove 실패');
  if (info) dropResources(main.path, info.projectId);

  if (target.branch?.startsWith('worktree-')) {
    try {
      git(['branch', '-d', target.branch], { cwd: main.path });
    } catch {
      console.error(`[worktree] 브랜치 ${target.branch} 는 병합되지 않아 남겨 둡니다.`);
    }
  }
}

function cmdList() {
  const [main, ...others] = listWorktrees();
  const row = (branch, slot, ports, stack, path) => console.log([branch ?? '', slot, ports, stack, path].join('\t'));
  const fmt = (p) =>
    `web ${p.web} · relay ${p.relay} · supabase ${p.api} · db ${p.db} · studio ${p.studio} · mail ${p.mail}`;

  row(main.branch, 'slot 0', fmt(portsForSlot(0)), '(메인 스택)', main.path);

  for (const wt of others) {
    const info = readInfo(wt.path);

    if (info) row(wt.branch, `slot ${info.slot}`, fmt(portsForSlot(info.slot)), info.projectId, wt.path);
    else row(wt.branch, '-', '(전용 개발 환경 없음 — pnpm -w wt enable)', '', wt.path);
  }
}

function cmdRemove(positional, flags) {
  const key = positional[0];

  if (!key) fail('브랜치 이름이나 경로가 필요합니다: pnpm -w wt rm <branch|경로>');

  const [main, ...others] = listWorktrees();
  const target = matchWorktree(others, key);

  if (!target) fail(`worktree 를 찾을 수 없습니다: ${key} (메인 worktree 는 지울 수 없습니다)`);

  const info = readInfo(target.path);
  const args = ['worktree', 'remove', target.path];

  if (flags.force) args.push('--force');
  // 변경 사항이 남아 있으면 git 이 거부한다. 버려도 되는지 확인한 뒤 --force 를 준다.
  // .worktree.json 등 gitignored 파일만 남아 있으면 git 이 그대로 지운다(무시된 파일은 변경으로 보지 않는다).
  if (!run('git', args, main.path)) fail('git worktree remove 실패');
  if (info) dropResources(main.path, info.projectId);
  console.log(`[worktree] 제거 완료: ${target.path} (브랜치 ${target.branch} 는 남아 있습니다)`);
}

const [command, ...rest] = process.argv.slice(2);
const { positional, flags } = parseArgs(rest);

switch (command) {
  case 'new':
    cmdNew(positional, flags);
    break;
  case 'ls':
    cmdList();
    break;
  case 'rm':
    cmdRemove(positional, flags);
    break;
  case 'enable':
    cmdEnable(positional);
    break;
  case 'gc':
    cmdGc();
    break;
  case 'hook-create':
    hookCreate();
    break;
  case 'hook-remove':
    hookRemove();
    break;
  default:
    fail('사용법: pnpm -w wt <new|ls|rm|enable|gc> ... (scripts/dev/worktree.mjs 헤더 참고)');
}
