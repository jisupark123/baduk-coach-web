#!/usr/bin/env node
/**
 * 로컬 개발 환경을 한 번에 띄운다 — 서버의 로컬 Supabase 스택 준비, 웹 env 맞추기, 웹(Next) dev 서버·커서 릴레이 서버 실행.
 * 메인 worktree 와 전용 개발 환경이 있는 worktree 모두에서 같은 명령으로 동작하고, 포트는 그 worktree 의 slot 을 따른다
 * (scripts/dev/worktree-info.mjs, docs/LOCAL_DEV.md).
 *
 * 사용법 (레포 어디서든):
 *   pnpm -w dev                 # 로컬 Supabase 스택 + Next dev 서버 + 커서 릴레이 서버
 *   pnpm -w dev -- --turbo      # `--` 뒤는 `next dev`에 그대로 넘긴다
 *   pnpm -w dev -- --tailscale  # 같은 tailnet 의 폰에서도 HTTPS 로 접속하게 연다(tailscale.mjs, docs/LOCAL_DEV.md §9)
 *   pnpm -w dev:web             # 스택 없이 `apps/web/.env.local`의 운영 Supabase 를 보는 Next dev 서버(이 스크립트를 거치지 않는다.
 *                               # apps/web 의 `pnpm dev:remote`와 같다)
 *
 * 순서:
 *   1. 웹·릴레이 포트가 비어 있는지 확인한다. 이 체크아웃에서 남은 프로세스가 잡고 있으면 정리한다. 다른 프로세스가 잡고 있으면
 *      웹 포트는 멈추고, 릴레이 포트는 경고만 하고 릴레이 없이 진행한다.
 *   2. apps/server 의 `pnpm db:start`(scripts/stack.mjs start) — 로컬 Supabase 스택을 띄우고 미적용 마이그레이션을 적용한다.
 *   3. 스택의 주소·키를 읽어 `NEXT_PUBLIC_*` 환경변수로 실어 웹 앱 폴더(apps/web)에서 `next dev`를 띄운다
 *      (`.env.local`은 고치지 않는다 — local-env.mjs). 릴레이 주소(`NEXT_PUBLIC_CURSOR_RELAY_URL`)도 함께 넘긴다.
 *      QA 로그인(`/auth/qa-login`, apps/web/docs/QA.md)을 여는 `QA_LOGIN=1`도 함께 넘긴다.
 *   4. apps/server 의 `pnpm dev:relay`(scripts/relay-dev.mjs)로 커서 릴레이 서버를 띄운다. 로그에는 `[relay]`를 붙인다.
 *      릴레이가 죽어도 웹은 계속 돈다 — 웹은 릴레이에 붙지 못하면 Supabase Realtime 으로 커서를 보낸다.
 *   5. 포트가 열리면 주소를 다시 정리해 출력한다.
 *
 * 실행 중 키 입력: `p` 포트 정보 다시 출력, `r` 릴레이 다시 띄우기, `h` 도움말, `Ctrl+C` 종료. 로그가 쌓여 포트 표가 밀려 올라가도 다시 볼 수 있다.
 * 터미널(TTY)일 때만 받는다 — stdin 을 raw 모드로 두므로 Ctrl+C 도 여기서 받아 자식에게 전달한다.
 * 릴레이 다시 띄우기는 `SIGUSR2` 신호로도 한다(터미널이 없는 실행 — e2e 가 릴레이 장애를 흉내 낸 뒤 복구할 때, apps/web/e2e/support/relay.ts).
 *
 * 종료: Next·릴레이를 각각 별도 프로세스 그룹으로 띄우고, 끌 때 **그룹 전체**에 신호를 보낸다(next 가 띄운 워커·tsx 가 띄운 서버가
 * 고아로 남아 포트를 잡지 않게). Next 가 끝나면 릴레이도 함께 내리고 끝난다.
 * Supabase 스택은 내리지 않는다 — 다음 `pnpm dev`가 바로 뜨도록 둔다. 내릴 때는 apps/server 에서 `pnpm db:stop`.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

import { appEnv, readStackStatus } from './local-env.mjs';
import { isPortOpen } from './net.mjs';
import { assertSharedHost } from './shared-host.mjs';
import { openTailscale } from './tailscale.mjs';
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
  const WRAPPER = /pnpm|scripts\/dev\/dev\.mjs|node_modules\/\.bin\/next|next-server|next dev|scripts\/relay-dev\.mjs|tsx/;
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
    ['릴레이', `ws://localhost:${ports.relay}/cursor  (상태: http://localhost:${ports.relay}/healthz)`],
    ['QA 로그인', `http://localhost:${ports.web}/auth/qa-login?as=owner  (apps/web/docs/QA.md)`],
    ['Supabase', `http://127.0.0.1:${ports.api}`],
    ['Studio', `http://127.0.0.1:${ports.studio}`],
    ['메일함', `http://127.0.0.1:${ports.mail}  (Mailpit — 로컬에서 보낸 메일)`],
    ['DB', `postgresql://postgres:postgres@127.0.0.1:${ports.db}/postgres`],
    ...(tailscale
      ? [
          ['Tailscale', `${tailscale.webOrigin}  (폰·PC 모두 이 주소로 접속)`],
          ['폰 QA 로그인', `${tailscale.webOrigin}/auth/qa-login?as=owner`],
          ...(tailscale.phoneWarning ? [['⚠️  폰 접속', tailscale.phoneWarning]] : []),
        ]
      : []),
    ['스택', `${ctx.projectId}  (내리기: apps/server 에서 pnpm db:stop)`],
  ];
  // 한글은 터미널에서 두 칸을 차지한다 — 글자 수가 아니라 표시 폭으로 맞춘다
  const displayWidth = (text) => [...text].reduce((sum, char) => sum + (/[ㄱ-힝]/.test(char) ? 2 : 1), 0);
  const width = Math.max(...rows.map(([label]) => displayWidth(label)));

  return [
    `──────── next-hansu 개발 환경 · ${title} ────────`,
    ...rows.map(([label, value]) => `  ${label}${' '.repeat(width + 2 - displayWidth(label))}${value}`),
    `  키: p 포트 다시 보기 · r 릴레이 다시 띄우기 · h 도움말 · Ctrl+C 종료`,
    '──────────────────────────────────────────────────',
  ].join('\n');
}

/**
 * 포트를 비운다. 이 체크아웃에서 이전 실행이 남긴 프로세스(Next dev 서버·릴레이)가 잡고 있으면 정리하고 true,
 * 다른 프로세스가 잡고 있거나 정리해도 비지 않으면 false. next·릴레이는 각자의 프로젝트 폴더(apps/*)에서 돌지만
 * 그 폴더도 체크아웃 루트 아래라 루트 기준으로 판별한다.
 */
async function clearPort(port, label) {
  if (!(await isPortOpen(port))) return true;

  const table = processTable();
  const exclude = selfAndAncestors(table);
  const owners = listenPids(port);
  const ours =
    owners.length > 0 &&
    owners.every((pid) => {
      const cwd = cwdOf(pid);

      return cwd === ctx.root || cwd?.startsWith(`${ctx.root}/`);
    });

  if (!ours) return false;

  const leftovers = new Set();

  for (const owner of owners) for (const pid of leftoverTree(table, owner, exclude)) leftovers.add(pid);
  console.log(`[dev] 이전 실행이 남긴 프로세스 ${leftovers.size}개를 정리합니다 (이 체크아웃의 ${label}, 포트 ${port}).`);
  await killAll([...leftovers]);

  return !(await isPortOpen(port));
}

assertSharedHost('dev');

const TAILSCALE_FLAG = '--tailscale';
const args = process.argv.slice(2).filter((arg) => arg !== '--');
const nextArgs = args.filter((arg) => arg !== TAILSCALE_FLAG);
const ctx = requireContext();
const port = ctx.ports.web;
const relayPort = ctx.ports.relay;
/** `--tailscale`로 연 주소들(tailscaleUrls). 쓰지 않으면 null */
let tailscale = null;
let stopping = false;

// 1. 포트 확인 — 이 체크아웃에서 남은 프로세스면 정리하고, 아니면 멈춘다(릴레이는 경고만 하고 건너뛴다)
if (!(await clearPort(port, 'Next dev 서버')))
  fail(`웹 포트 ${port}가 이미 사용 중입니다. 먼저 내리세요: ${portOwner(port) || '사용 중'}`);

const relayEnabled = await clearPort(relayPort, '릴레이');

if (!relayEnabled)
  console.warn(
    `[dev] ⚠️  릴레이 포트 ${relayPort}가 이미 사용 중이라 릴레이 없이 띄웁니다(웹은 커서를 Supabase 로 보낸다): ${portOwner(relayPort) || '사용 중'}`,
  );

// `--tailscale`: 열 수 없으면 스택을 띄우기 전에 멈춘다. 이후 env 는 localhost 대신 여기서 받은 주소를 쓴다
if (args.includes(TAILSCALE_FLAG)) {
  try {
    tailscale = await openTailscale(ctx, (name) => {
      if (!stopping) console.warn(`[dev] ⚠️  Tailscale 연결(${name})이 끝났습니다. 폰에서 접속하려면 pnpm dev 를 다시 띄우세요.`);
    });
  } catch (error) {
    fail(error.message);
  }
}

// 2. 스택·DB — 서버 프로젝트가 소유한다
const stack = spawnSync('pnpm', ['db:start'], { cwd: join(ctx.root, SERVER_DIR), stdio: 'inherit' });

if (stack.status !== 0) fail('로컬 Supabase 스택을 띄우지 못했습니다. 위 로그를 확인하세요.');

// 3. 앱 env — 파일을 고치지 않고 환경변수로 넘긴다(Next 는 환경변수를 .env* 파일보다 우선한다)
const status = readStackStatus(ctx);

if (!status) fail('스택 상태를 읽지 못했습니다. apps/server 에서 `pnpm db:status`로 확인하세요.');

// QA_LOGIN: QA 로그인 경로(apps/web/src/app/auth/qa-login/route.ts)를 연다. 로컬 스택을 보는 여기서만 넘긴다(`pnpm dev:remote`에는 없다)
// TAILSCALE_WEB_ORIGIN: next.config.ts 의 allowedDevOrigins 와 릴레이의 ALLOWED_ORIGINS(relay-dev.mjs)가 읽는다
const tailscaleEnv = tailscale ? { TAILSCALE_WEB_ORIGIN: tailscale.webOrigin } : {};
const env = { ...process.env, ...appEnv(ctx, status, tailscale), ...tailscaleEnv, QA_LOGIN: '1' };

console.log(`\n${summary(ctx)}\n`);

// 4. Next dev 서버 — next 는 웹 패키지의 의존성이고, 웹 앱 폴더에서 띄워야 `.env.local`·설정 파일을 읽는다
const webRoot = join(ctx.root, WEB_DIR);
// Next 는 기본으로 모든 인터페이스에 열린다. Tailscale 로 열 때는 같은 LAN 에 보이지 않게 루프백에만 연다(serve 가 127.0.0.1 로 연결한다)
const hostArgs = tailscale ? ['-H', '127.0.0.1'] : [];
const child = spawn(join(webRoot, 'node_modules/.bin/next'), ['dev', '-p', String(port), ...hostArgs, ...nextArgs], {
  cwd: webRoot,
  env,
  // stdin 은 이 프로세스가 키 입력을 받으려고 가진다(자식에게 넘기지 않는다).
  // detached: 새 프로세스 그룹(pgid = child.pid)으로 띄워, 끌 때 next 아래 워커까지 그룹 단위로 신호를 보낸다.
  stdio: ['ignore', 'inherit', 'inherit'],
  detached: true,
});

/** 프로세스 그룹 전체에 신호를 보낸다. 이미 없으면 무시한다. */
function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    // 그룹이 이미 없다
  }
}

function groupAlive(pid) {
  return alive(-pid);
}

/** 그룹에 남은 프로세스를 SIGTERM 으로 끝내고, 5초 안에 안 끝나면 SIGKILL 한다. */
async function endGroup(pid) {
  if (!groupAlive(pid)) return;

  signalGroup(pid, 'SIGTERM');
  await waitWhile(() => groupAlive(pid));
  signalGroup(pid, 'SIGKILL');
}

// 5. 커서 릴레이 — 서버 프로젝트의 `pnpm dev:relay`(스택 주소·키·웹 origin 은 그 스크립트가 스택에서 읽는다).
//    Next 와 같은 이유로 별도 프로세스 그룹으로 띄운다(tsx watch 가 띄운 서버까지 그룹 단위로 끈다).
//    로그는 줄마다 `[relay]`를 붙여 Next 로그와 구분한다. 릴레이가 끝나도 웹은 계속 돈다.
function startRelay() {
  const proc = spawn('pnpm', ['--silent', 'dev:relay'], {
    cwd: join(ctx.root, SERVER_DIR),
    env: { ...process.env, ...tailscaleEnv },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });

  createInterface({ input: proc.stdout }).on('line', (line) => console.log(`[relay] ${line}`));
  createInterface({ input: proc.stderr }).on('line', (line) => console.error(`[relay] ${line}`));
  proc.on('exit', async (code, signal) => {
    // tsx 가 띄운 서버 등 그룹에 남은 프로세스를 정리한다
    await endGroup(proc.pid);

    // 다시 띄우려고 내린 것이면 알리지 않는다
    if (!stopping && proc !== replacedRelay)
      console.warn(
        `[dev] ⚠️  릴레이가 끝났습니다(${signal ?? `code ${code}`}). 웹은 계속 돌고 커서는 Supabase 로 보냅니다. ` +
          '다시 띄우려면 r 키를 누르세요.',
      );
  });
  announceRelayReady(proc);

  return proc;
}

/** 릴레이 포트가 열리면 한 번 알린다. 프로세스가 끝나거나 1분이 지나면 그만 본다 */
function announceRelayReady(proc) {
  const startedAt = Date.now();
  const relayTimer = setInterval(async () => {
    if (await isPortOpen(relayPort)) {
      clearInterval(relayTimer);
      console.log(`[dev] ✅ 릴레이 준비됨 — ws://localhost:${relayPort}/cursor`);
    } else if (proc.exitCode !== null || proc.signalCode !== null || Date.now() - startedAt > 60_000) {
      clearInterval(relayTimer);
    }
  }, 500);

  relayTimer.unref();
}

let relay = null;
// 다시 띄우려고 내리는 중인 릴레이. 그 exit 는 경고하지 않는다
let replacedRelay = null;
let restartingRelay = false;

/**
 * 릴레이를 (다시) 띄운다 — `r` 키·`SIGUSR2`. 떠 있으면 그룹째 내린 뒤 띄운다. 다른 프로세스가 릴레이 포트를 잡고 있으면 띄우지 않는다.
 * 새 릴레이도 이 프로세스가 관리하므로 끌 때 함께 내려간다(고아로 남지 않는다).
 */
async function restartRelay() {
  if (stopping || restartingRelay) return;

  restartingRelay = true;

  try {
    if (relay && relay.exitCode === null && relay.signalCode === null) {
      replacedRelay = relay;
      await endGroup(relay.pid);
    }

    if (await isPortOpen(relayPort)) {
      console.warn(
        `[dev] ⚠️  릴레이 포트 ${relayPort}가 사용 중이라 다시 띄우지 않습니다: ${portOwner(relayPort) || '사용 중'}`,
      );

      return;
    }

    if (stopping) return;

    console.log('[dev] 릴레이를 다시 띄웁니다.');
    relay = startRelay();
  } finally {
    restartingRelay = false;
  }
}

if (relayEnabled) relay = startRelay();

/** 끌 때 신호를 보낼 프로세스 그룹들(Next, 지금의 릴레이) */
const groups = () => [child.pid, relay?.pid].filter(Boolean);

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
const HELP = '[dev] 키: p 포트 다시 보기 · r 릴레이 다시 띄우기 · h 도움말 · Ctrl+C 종료';

function stop() {
  // 두 번째 Ctrl+C 는 자식이 정리하지 못하고 멈춘 경우다 — 강제로 끝낸다
  if (stopping) {
    for (const pid of groups()) signalGroup(pid, 'SIGKILL');

    return;
  }

  stopping = true;
  console.log('\n[dev] 종료 중... (멈추면 Ctrl+C 를 한 번 더 누르면 강제 종료)');
  for (const pid of groups()) signalGroup(pid, 'SIGINT');
  // 신호를 무시하는 프로세스가 있어도 결국 끝나게 한다
  setTimeout(() => groups().forEach((pid) => signalGroup(pid, 'SIGTERM')), 3000).unref();
  setTimeout(() => groups().forEach((pid) => signalGroup(pid, 'SIGKILL')), 8000).unref();
}

if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (key) => {
    if (key === '\u0003')
      stop(); // raw 모드에서는 Ctrl+C 가 SIGINT 가 아니라 입력으로 온다
    else if (key === 'p' || key === 'P') console.log(`\n${summary(ctx)}\n`);
    else if (key === 'r' || key === 'R') void restartRelay();
    else if (key === 'h' || key === 'H' || key === '?') console.log(HELP);
  });
}

// 터미널을 닫으면(SIGHUP) 별도 그룹의 자식에게는 신호가 가지 않으므로 여기서 함께 끈다
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stop());
process.on('SIGUSR2', () => void restartRelay());

// next 가 끝나도 그 아래 프로세스가 남을 수 있다 — 그룹이 빌 때까지 정리하고, 릴레이도 함께 내린 뒤 나간다
child.on('exit', async (code) => {
  stopping = true;
  await Promise.all(groups().map(endGroup));

  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  process.exit(code ?? 0);
});
