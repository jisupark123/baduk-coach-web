import { execFileSync } from 'node:child_process';

import { requireContext } from '../../../../scripts/dev/worktree-info.mjs';

/**
 * 이 체크아웃의 `pnpm dev`가 띄운 커서 릴레이를 죽이거나 멈췄다가 되살린다 — 릴레이 장애 e2e(cursor-relay.e2e.ts)용.
 *
 * - 릴레이는 `pnpm dev`(scripts/dev/dev.mjs)가 별도 프로세스 그룹(`pnpm dev:relay` → relay-dev.mjs → tsx watch → 서버)으로 띄운다.
 *   포트(레포 루트의 docs/LOCAL_DEV.md §3)를 잡은 서버 프로세스에서 부모를 따라 올라가 그 그룹과 dev.mjs 를 찾는다.
 * - 죽이기: 릴레이 그룹 전체에 SIGKILL(서버가 갑자기 죽은 상황 — 소켓이 바로 끊긴다).
 * - 멈추기: 서버 프로세스에 SIGSTOP(프로세스는 멈췄는데 TCP 는 살아 있는 상황 — 브라우저는 끊긴 줄 모른다). 되살릴 때 SIGCONT.
 * - 다시 띄우기: dev.mjs 에 SIGUSR2. dev.mjs 가 릴레이를 새로 띄우고 계속 관리하므로 테스트가 끝나도 고아로 남지 않는다.
 * - `restore()`는 무엇을 했든 릴레이가 `/healthz` 200 을 돌려주는 상태로 되돌린다. fixture 가 테스트 뒤(실패해도) 부른다.
 */
const { ports } = requireContext();

if (!ports) throw new Error('이 체크아웃의 포트를 알 수 없습니다.');

export const RELAY_PORT = ports.relay;

const HEALTH_URL = `http://127.0.0.1:${RELAY_PORT}/healthz`;

interface Proc {
  ppid: number;
  pgid: number;
  command: string;
}

function processTable(): Map<number, Proc> {
  const table = new Map<number, Proc>();
  const out = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,pgid=,command='], { encoding: 'utf8' });

  for (const line of out.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line);

    if (match) table.set(Number(match[1]), { ppid: Number(match[2]), pgid: Number(match[3]), command: match[4]! });
  }

  return table;
}

/** 릴레이 포트를 LISTEN 중인 pid. 없으면 null */
function listenPid(): number | null {
  try {
    const out = execFileSync('lsof', ['-nP', `-iTCP:${RELAY_PORT}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8' });
    const pid = Number(out.split('\n').find(Boolean));

    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

interface RelayProcess {
  /** 포트를 잡은 서버 프로세스 */
  serverPid: number;
  /** 릴레이 프로세스 그룹(dev.mjs 가 detached 로 띄운 `pnpm dev:relay`) */
  groupId: number;
  /** 릴레이를 띄운 `pnpm dev`(scripts/dev/dev.mjs) */
  devPid: number;
}

/** 포트를 잡은 서버에서 부모를 따라 올라가 dev.mjs 를 찾는다. `pnpm dev`가 띄운 릴레이가 아니면 null */
function findRelayProcess(): RelayProcess | null {
  const serverPid = listenPid();

  if (!serverPid) return null;

  const table = processTable();
  const groupId = table.get(serverPid)?.pgid;

  for (let pid = table.get(serverPid)?.ppid; pid && pid > 1; pid = table.get(pid)?.ppid) {
    const proc = table.get(pid);

    if (!proc) break;

    // dev.mjs 와 다른 그룹이어야 그룹째 죽여도 dev.mjs·Next 가 남는다
    if (/scripts\/dev\/dev\.mjs/.test(proc.command))
      return groupId && groupId !== proc.pgid ? { serverPid, groupId, devPid: pid } : null;
  }

  return null;
}

export async function isRelayHealthy(): Promise<boolean> {
  try {
    const response = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(1000) });

    return response.ok;
  } catch {
    return false;
  }
}

function alive(pid: number) {
  try {
    process.kill(pid, 0);

    return true;
  } catch {
    return false;
  }
}

/** check 가 참이 될 때까지 기다린다. 시간 안에 안 되면 던진다 */
async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs: number, what: string) {
  const deadline = Date.now() + timeoutMs;

  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`${timeoutMs}ms 안에 ${what}`);

    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

export class RelayControl {
  /** 이 테스트가 부른 dev.mjs. 릴레이를 죽인 뒤에도 다시 띄울 곳을 알아야 한다 */
  private readonly devPid: number;
  /** SIGSTOP 으로 멈춘 서버 pid */
  private frozenPid: number | null = null;

  private constructor(devPid: number) {
    this.devPid = devPid;
  }

  /** 지금 떠 있는 `pnpm dev`의 릴레이를 잡는다. 없으면 이유와 함께 던진다 */
  static async attach(): Promise<RelayControl> {
    const relay = findRelayProcess();

    if (!relay || !(await isRelayHealthy()))
      throw new Error(
        `포트 ${RELAY_PORT}에 \`pnpm dev\`가 띄운 릴레이가 없습니다. 레포 루트에서 \`pnpm dev\`로 띄웠는지, 다른 프로세스가 ` +
          '릴레이 포트를 잡고 있지 않은지 확인하세요(docs/LOCAL_DEV.md §1).',
      );

    return new RelayControl(relay.devPid);
  }

  private current(): RelayProcess {
    const relay = findRelayProcess();

    if (!relay) throw new Error(`포트 ${RELAY_PORT}에 릴레이가 떠 있지 않습니다.`);

    return relay;
  }

  /** 릴레이 그룹을 SIGKILL 로 죽이고 포트가 닫힐 때까지 기다린다 */
  async kill() {
    const { groupId } = this.current();

    process.kill(-groupId, 'SIGKILL');
    await waitFor(() => listenPid() === null, 5000, `릴레이 포트 ${RELAY_PORT}가 닫히지 않았습니다.`);
  }

  /** dev.mjs 에 릴레이를 다시 띄우게 하고 `/healthz`가 200 을 돌려줄 때까지 기다린다 */
  async restart() {
    if (!alive(this.devPid)) throw new Error(`릴레이를 띄운 pnpm dev(pid ${this.devPid})가 끝났습니다.`);

    process.kill(this.devPid, 'SIGUSR2');
    await waitFor(isRelayHealthy, 60_000, '다시 띄운 릴레이가 /healthz 에 응답하지 않았습니다.');
  }

  /** 서버 프로세스를 SIGSTOP 으로 멈춘다. 연결은 열린 채로 남는다 */
  freeze() {
    const { serverPid } = this.current();

    process.kill(serverPid, 'SIGSTOP');
    this.frozenPid = serverPid;
  }

  /** 멈춘 서버를 SIGCONT 로 되살리고 `/healthz`가 200 을 돌려줄 때까지 기다린다 */
  async thaw() {
    if (this.frozenPid === null) return;

    if (alive(this.frozenPid)) process.kill(this.frozenPid, 'SIGCONT');
    this.frozenPid = null;
    await waitFor(isRelayHealthy, 10_000, '되살린 릴레이가 /healthz 에 응답하지 않았습니다.');
  }

  /** 무엇을 했든 릴레이가 응답하는 상태로 되돌린다 */
  async restore() {
    await this.thaw();

    if (await isRelayHealthy()) return;

    // 응답이 없는데 포트를 잡은 프로세스가 있으면(멈춘 채 남았거나 다른 프로세스) 건드리지 않고 알린다
    if (listenPid() !== null) throw new Error(`릴레이 포트 ${RELAY_PORT}를 잡은 프로세스가 응답하지 않습니다.`);

    await this.restart();
  }
}
