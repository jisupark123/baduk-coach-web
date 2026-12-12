#!/usr/bin/env node
/**
 * 로컬 개발 환경을 한 번에 띄운다 — 서버의 로컬 Supabase 스택 준비, 웹 env 맞추기, 웹(Next) dev 서버 실행.
 * 메인 worktree 와 전용 개발 환경이 있는 worktree 모두에서 같은 명령으로 동작하고, 포트는 그 worktree 의 slot 을 따른다
 * (scripts/dev/worktree-info.mjs, docs/LOCAL_DEV.md).
 *
 * 사용법 (레포 어디서든):
 *   pnpm -w dev                 # 로컬 Supabase 스택 + Next dev 서버
 *   pnpm -w dev -- --turbo      # `--` 뒤는 `next dev`에 그대로 넘긴다
 *   pnpm -w dev:web             # 스택 없이 `apps/web/.env.local`의 운영 Supabase 를 보는 Next dev 서버(이 스크립트를 거치지 않는다.
 *                               # apps/web 의 `pnpm dev:remote`와 같다)
 *
 * 순서:
 *   1. 웹 포트가 비어 있는지 확인한다. 이 체크아웃에서 남은 프로세스가 잡고 있으면 정리하고, 아니면 멈춘다.
 *   2. apps/server 의 `pnpm db:start`(scripts/stack.mjs start) — 로컬 Supabase 스택을 띄우고 미적용 마이그레이션을 적용한다.
 *   3. 스택의 주소·키를 읽어 `NEXT_PUBLIC_*` 환경변수로 실어 웹 앱 폴더(apps/web)에서 `next dev`를 띄운다
 *      (`.env.local`은 고치지 않는다 — local-env.mjs).
 *      QA 로그인(`/auth/qa-login`, apps/web/docs/QA.md)을 여는 `QA_LOGIN=1`도 함께 넘긴다.
 *   4. 포트가 열리면 주소를 다시 정리해 출력한다.
 *
 * 실행 중 키 입력: `p` 포트 정보 다시 출력, `h` 도움말, `Ctrl+C` 종료. 로그가 쌓여 포트 표가 밀려 올라가도 다시 볼 수 있다.
 * 터미널(TTY)일 때만 받는다 — stdin 을 raw 모드로 두므로 Ctrl+C 도 여기서 받아 자식에게 전달한다.
 *
 * 종료: Next 를 별도 프로세스 그룹으로 띄우고, 끌 때 **그룹 전체**에 신호를 보낸다(next 가 띄운 워커가 고아로 남아 포트를 잡지 않게).
 * Supabase 스택은 내리지 않는다 — 다음 `pnpm dev`가 바로 뜨도록 둔다. 내릴 때는 apps/server 에서 `pnpm db:stop`.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { appEnv, readStackStatus } from './local-env.mjs';
import { isPortOpen } from './net.mjs';
import { requireContext, SERVER_DIR, WEB_DIR } from './worktree-info.mjs';

function fail(message) {
  console.error(`[dev] ${message}`);
  process.exit(1);
}

/** 포트를 잡고 있는 프로세스 설명(lsof). 못 찾으면 빈 문자열. */
function portOwner(port) {
  try {
    const out = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fpc'], { encoding: 'utf8' });
    const pid = out.match(/^p(\d+)/m)?.[1];
    const command = out.match(/^c(.+)$/m)?.[1];

    return pid ? `${command} (pid ${pid})` : '';
  } catch {
    return '';
  }
}

/** 프로세스 표: pid → { ppid, command } */
function processTable() {
  const table = new Map();
  const out = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,command='], { encoding: 'utf8' });

  for (const line of out.split('\n')) {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/);

    if (match) table.set(Number(match[1]), { ppid: Number(match[2]), command: match[3] });
  }

  return table;
}

/** 포트를 LISTEN 중인 pid 들 */
function listenPids(port) {
  try {
    const out = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' });

    return [...new Set(out.split('\n').filter(Boolean).map(Number))];
  } catch {
    return [];
  }
}

/** 프로세스의 작업 디렉터리. 못 읽으면 null. */
function cwdOf(pid) {
  try {
    const out = execFileSync('lsof', ['-a', '-p', String(pid), '-d', 'cwd', '-Fn'], { encoding: 'utf8' });

    return out.match(/^n(.+)$/m)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** 이 프로세스와 조상(pnpm dev 래퍼·셸 등) — 정리 대상에서 뺀다 */
function selfAndAncestors(table) {
  const set = new Set();

  for (let pid = process.pid; pid > 1 && !set.has(pid); pid = table.get(pid)?.ppid ?? 1) set.add(pid);

  return set;
}

/**
 * 포트를 잡은 프로세스에서 위로 올라가 이전 `pnpm dev`가 남긴 트리의 뿌리(pnpm·next 래퍼)를 찾고,
 * 그 아래 전체를 돌려준다. 래퍼가 아닌 프로세스(셸 등)를 만나면 거기서 멈춘다.
 */
function leftoverTree(table, owner, exclude) {
  const WRAPPER = /pnpm|scripts\/dev\/dev\.mjs|node_modules\/\.bin\/next|next-server|next dev/;
  let root = owner;

  for (;;) {
    const parent = table.get(root)?.ppid;

    if (!parent || parent <= 1 || exclude.has(parent) || !WRAPPER.test(table.get(parent)?.command ?? '')) break;
    root = parent;
  }

  const tree = new Set([root]);
  let grew = true;

  while (grew) {
    grew = false;

    for (const [pid, { ppid }] of table) {
      if (tree.has(ppid) && !tree.has(pid) && !exclude.has(pid)) {
        tree.add(pid);
        grew = true;
      }
    }
  }

  return tree;
}

function alive(pid) {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
}

/** check() 가 참인 동안 최대 5초(200ms 간격) 기다린다. */
async function waitWhile(check) {
  for (let i = 0; i < 25 && check(); i++) await new Promise((r) => setTimeout(r, 200));
}

/** SIGTERM 을 보내고 5초 안에 안 끝나면 SIGKILL 한다. */
async function killAll(pids) {
  for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGTERM');
  await waitWhile(() => pids.some(alive));
  for (const pid of pids) if (alive(pid)) process.kill(pid, 'SIGKILL');
}

function summary(ctx) {
  const { ports } = ctx;
  const title = ctx.isMain ? '메인 (slot 0)' : `worktree ${ctx.info.slug} (slot ${ctx.info.slot})`;
  const rows = [
    ['웹', `http://localhost:${ports.web}`],
    ['QA 로그인', `http://localhost:${ports.web}/auth/qa-login?as=owner  (apps/web/docs/QA.md)`],
    ['Supabase', `http://127.0.0.1:${ports.api}`],
    ['Studio', `http://127.0.0.1:${ports.studio}`],
    ['메일함', `http://127.0.0.1:${ports.mail}  (Mailpit — 로컬에서 보낸 메일)`],
    ['DB', `postgresql://postgres:postgres@127.0.0.1:${ports.db}/postgres`],
    ['스택', `${ctx.projectId}  (내리기: apps/server 에서 pnpm db:stop)`],
  ];
  // 한글은 터미널에서 두 칸을 차지한다 — 글자 수가 아니라 표시 폭으로 맞춘다
  const displayWidth = (text) => [...text].reduce((sum, char) => sum + (/[ㄱ-힝]/.test(char) ? 2 : 1), 0);
  const width = Math.max(...rows.map(([label]) => displayWidth(label)));

  return [
    `──────── baduk-coach 개발 환경 · ${title} ────────`,
    ...rows.map(([label, value]) => `  ${label}${' '.repeat(width + 2 - displayWidth(label))}${value}`),
    `  키: p 포트 다시 보기 · h 도움말 · Ctrl+C 종료`,
    '──────────────────────────────────────────────────',
  ].join('\n');
}

const nextArgs = process.argv.slice(2).filter((arg) => arg !== '--');
const ctx = requireContext();
const port = ctx.ports.web;

// 1. 포트 확인 — 이 체크아웃에서 남은 프로세스면 정리하고, 아니면 멈춘다
//    next 는 웹 앱 폴더(apps/web)에서 돌지만 그 폴더도 체크아웃 루트 아래라 루트 기준으로 판별한다
if (await isPortOpen(port)) {
  const table = processTable();
  const exclude = selfAndAncestors(table);
  const owners = listenPids(port);
  const ours =
    owners.length > 0 &&
    owners.every((pid) => {
      const cwd = cwdOf(pid);

      return cwd === ctx.root || cwd?.startsWith(`${ctx.root}/`);
    });

  if (!ours) fail(`웹 포트 ${port}가 이미 사용 중입니다. 먼저 내리세요: ${portOwner(port) || '사용 중'}`);

  const leftovers = new Set();

  for (const owner of owners) for (const pid of leftoverTree(table, owner, exclude)) leftovers.add(pid);
  console.log(`[dev] 이전 실행이 남긴 프로세스 ${leftovers.size}개를 정리합니다 (이 체크아웃의 Next dev 서버).`);
  await killAll([...leftovers]);

  if (await isPortOpen(port)) fail(`웹 포트 ${port}가 아직 사용 중입니다: ${portOwner(port)}`);
}

// 2. 스택·DB — 서버 프로젝트가 소유한다
const stack = spawnSync('pnpm', ['db:start'], { cwd: join(ctx.root, SERVER_DIR), stdio: 'inherit' });

if (stack.status !== 0) fail('로컬 Supabase 스택을 띄우지 못했습니다. 위 로그를 확인하세요.');

// 3. 앱 env — 파일을 고치지 않고 환경변수로 넘긴다(Next 는 환경변수를 .env* 파일보다 우선한다)
const status = readStackStatus(ctx);

if (!status) fail('스택 상태를 읽지 못했습니다. apps/server 에서 `pnpm db:status`로 확인하세요.');

// QA_LOGIN: QA 로그인 경로(apps/web/src/app/auth/qa-login/route.ts)를 연다. 로컬 스택을 보는 여기서만 넘긴다(`pnpm dev:remote`에는 없다)
const env = { ...process.env, ...appEnv(ctx, status), QA_LOGIN: '1' };

console.log(`\n${summary(ctx)}\n`);

// 4. Next dev 서버 — next 는 웹 패키지의 의존성이고, 웹 앱 폴더에서 띄워야 `.env.local`·설정 파일을 읽는다
const webRoot = join(ctx.root, WEB_DIR);
const child = spawn(join(webRoot, 'node_modules/.bin/next'), ['dev', '-p', String(port), ...nextArgs], {
  cwd: webRoot,
  env,
  // stdin 은 이 프로세스가 키 입력을 받으려고 가진다(자식에게 넘기지 않는다).
  // detached: 새 프로세스 그룹(pgid = child.pid)으로 띄워, 끌 때 next 아래 워커까지 그룹 단위로 신호를 보낸다.
  stdio: ['ignore', 'inherit', 'inherit'],
  detached: true,
});

// 포트가 열리면 주소를 다시 정리해 출력한다(로그에 묻히지 않게)
const startedAt = Date.now();
const timer = setInterval(async () => {
  if (await isPortOpen(port)) {
    clearInterval(timer);
    console.log(`\n[dev] ✅ 웹 준비됨 — 포트 ${port}\n${summary(ctx)}\n`);
  } else if (Date.now() - startedAt > 5 * 60_000) {
    clearInterval(timer);
    console.warn(`[dev] 5분 안에 웹 포트 ${port}가 열리지 않았습니다.`);
  }
}, 1000);

timer.unref();

// 키 입력 — 로그에 묻힌 포트 정보를 다시 보거나 종료한다
const HELP = '[dev] 키: p 포트 다시 보기 · h 도움말 · Ctrl+C 종료';
let stopping = false;

/** Next 프로세스 그룹 전체에 신호를 보낸다. 이미 없으면 무시한다. */
function signalGroup(signal) {
  try {
    process.kill(-child.pid, signal);
  } catch {
    // 그룹이 이미 없다
  }
}

function groupAlive() {
  return alive(-child.pid);
}

function stop() {
  // 두 번째 Ctrl+C 는 자식이 정리하지 못하고 멈춘 경우다 — 강제로 끝낸다
  if (stopping) {
    signalGroup('SIGKILL');

    return;
  }

  stopping = true;
  console.log('\n[dev] 종료 중... (멈추면 Ctrl+C 를 한 번 더 누르면 강제 종료)');
  signalGroup('SIGINT');
  // 신호를 무시하는 프로세스가 있어도 결국 끝나게 한다
  setTimeout(() => signalGroup('SIGTERM'), 3000).unref();
  setTimeout(() => signalGroup('SIGKILL'), 8000).unref();
}

if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (key) => {
    if (key === '\u0003')
      stop(); // raw 모드에서는 Ctrl+C 가 SIGINT 가 아니라 입력으로 온다
    else if (key === 'p' || key === 'P') console.log(`\n${summary(ctx)}\n`);
    else if (key === 'h' || key === 'H' || key === '?') console.log(HELP);
  });
}

// 터미널을 닫으면(SIGHUP) 별도 그룹의 자식에게는 신호가 가지 않으므로 여기서 함께 끈다
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stop());

// next 가 끝나도 그 아래 프로세스가 남을 수 있다 — 그룹이 빌 때까지 정리한 뒤 나간다
child.on('exit', async (code) => {
  if (groupAlive()) {
    signalGroup('SIGTERM');
    await waitWhile(groupAlive);
    signalGroup('SIGKILL');
  }

  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  process.exit(code ?? 0);
});
