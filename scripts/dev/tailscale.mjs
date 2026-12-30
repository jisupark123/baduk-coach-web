/**
 * `pnpm dev -- --tailscale` — 이 체크아웃의 웹·Supabase API·커서 릴레이를 tailnet 에 HTTPS 로 연다(`tailscale serve`).
 * 같은 tailnet 에 있는 폰은 다른 네트워크에서도 접속한다. 인터넷에 공개하는 `tailscale funnel`은 쓰지 않는다.
 *
 * - 서비스마다 `tailscale serve`를 포그라운드로 하나씩 띄운다. 프로세스가 끝나면 그 설정도 사라져 사용자의 다른 serve 설정을 건드리지 않는다.
 * - HTTPS 페이지에서는 http·ws 요청이 막히므로 웹만이 아니라 Supabase API·릴레이도 함께 연다.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

import { phoneAccessWarning } from './phone-access.mjs';

/** macOS 앱에 든 CLI. PATH 에 `tailscale`이 없을 때 쓴다. */
const MAC_APP_CLI = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
const SERVE_TIMEOUT_MS = 30_000;
const CERT_TIMEOUT_MS = 180_000;

/**
 * 로컬 포트 → tailnet HTTPS 포트. 메인의 웹은 주소에 포트가 붙지 않게 443, 나머지는 로컬 포트 + 10000 이다
 * (같은 번호를 쓰면 모든 인터페이스에서 받는 로컬 서버와 부딪힌다).
 */
export function tailscalePorts(ctx) {
  const { web, api, relay } = ctx.ports;

  return { web: ctx.isMain ? 443 : web + 10_000, api: api + 10_000, relay: relay + 10_000 };
}

/** tailnet 에서 여는 주소들. `webOrigin`은 브라우저의 Origin 헤더와 같은 형식이다(443 이면 포트가 없다). */
export function tailscaleUrls(ctx, host) {
  const ports = tailscalePorts(ctx);

  return {
    webOrigin: new URL(`https://${host}:${ports.web}`).origin,
    apiUrl: `https://${host}:${ports.api}`,
    relayUrl: `wss://${host}:${ports.relay}/cursor`,
  };
}

/** `tailscale status --json` → 이 기기의 MagicDNS 이름. 연결되어 있지 않거나 이름이 없으면 null. */
export function hostFromStatus(status) {
  if (status?.BackendState !== 'Running') return null;

  return status.Self?.DNSName?.replace(/\.$/, '') || null;
}

function findCli() {
  try {
    execFileSync('tailscale', ['version'], { stdio: 'ignore' });

    return 'tailscale';
  } catch {
    return existsSync(MAC_APP_CLI) ? MAC_APP_CLI : null;
  }
}

/** `tailscale cert`의 오류 출력 → 사용자가 할 일 */
export function certHint(detail) {
  if (detail.includes('429')) return '발급 요청이 많아 잠시 막혔습니다. 이 주소를 연 탭을 모두 닫고 기다린 뒤 다시 실행하세요.';
  // 리눅스에서는 root 나 operator 로 지정한 사용자만 인증서와 serve 를 쓸 수 있다
  if (/access denied/i.test(detail)) return '권한이 없습니다. `sudo tailscale set --operator=$USER`를 한 번 실행하세요.';

  return 'Tailscale 연결을 확인하고 다시 실행하세요.';
}

/**
 * HTTPS 인증서를 미리 받는다(이미 있으면 바로 끝난다). 받지 않고 주소를 열면 접속할 때마다 발급을 새로 요청하고,
 * 끝나기 전에 브라우저가 끊고 다시 붙는 일이 반복되면 Tailscale 이 429 로 막는다. 인증서는 Tailscale 이 보관하므로 출력(개인 키 포함)은 버린다.
 */
function ensureCert(cli, host) {
  console.log('[dev] Tailscale HTTPS 인증서를 확인합니다. 처음에는 1~2분 걸릴 수 있습니다.');

  try {
    execFileSync(cli, ['cert', '--cert-file=-', '--key-file=-', host], {
      encoding: 'utf8',
      stdio: ['ignore', 'ignore', 'pipe'],
      timeout: CERT_TIMEOUT_MS,
    });
  } catch (error) {
    const detail = String(error.stderr ?? '').trim() || error.message;

    throw new Error(`Tailscale HTTPS 인증서를 받지 못했습니다. ${certHint(detail)}\n${detail}`);
  }
}

/** serve 하나를 띄우고 열릴 때까지 기다린다. 열리지 않으면 CLI 출력을 담은 Error 를 던진다. */
function startServe(cli, httpsPort, localPort) {
  const proc = spawn(cli, ['serve', `--https=${httpsPort}`, `http://127.0.0.1:${localPort}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  // 어떤 경로로 끝나든 serve 가 남아 포트를 잡지 않게 한다
  process.on('exit', () => proc.kill());

  return new Promise((done, reject) => {
    let output = '';
    let ready = false;

    const giveUp = (reason) => {
      clearTimeout(timer);
      proc.kill();
      reject(new Error(`tailscale serve --https=${httpsPort} 실패(${reason})\n${output.trim()}`));
    };
    const timer = setTimeout(() => giveUp('시간 초과'), SERVE_TIMEOUT_MS);
    const onData = (chunk) => {
      if (ready) return;

      output += chunk;

      if (output.includes('Available within your tailnet')) {
        ready = true;
        clearTimeout(timer);
        done(proc);
      } else if (/not enabled on your tailnet[\s\S]*https:\/\/\S+\s/.test(output)) {
        // CLI 는 관리 콘솔에서 켤 때까지 기다린다 — 안내 주소를 보여 주고 멈춘다
        giveUp('tailnet 에서 켜지 않음');
      }
    };

    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.on('error', (error) => giveUp(error.message));
    proc.on('exit', (code, signal) => {
      if (!ready) giveUp(signal ?? `code ${code}`);
    });
  });
}

/**
 * 웹·API·릴레이를 tailnet 에 열고 주소를 돌려준다. 열 수 없으면 사용자에게 보여 줄 메시지를 담은 Error 를 던진다.
 * `phoneWarning`은 폰이 닿지 못하는 포트가 있을 때의 안내다(없으면 null). `onClosed(이름)`은 열린 뒤에 serve 가 끝나면 부른다.
 */
export async function openTailscale(ctx, onClosed) {
  const cli = findCli();

  if (!cli) throw new Error('Tailscale 이 설치되어 있지 않습니다.');

  let status = null;

  try {
    status = JSON.parse(execFileSync(cli, ['status', '--json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  } catch {
    // 아래에서 연결되지 않은 것으로 알린다
  }

  const host = hostFromStatus(status);

  if (!host) throw new Error('Tailscale 에 연결되어 있지 않거나 MagicDNS 이름이 없습니다. Tailscale 앱에서 연결을 확인하세요.');

  if (!status.CertDomains?.length)
    throw new Error(
      'tailnet 의 HTTPS 인증서가 꺼져 있습니다. https://login.tailscale.com/admin/dns 의 "HTTPS Certificates"를 켠 뒤 다시 실행하세요.',
    );

  ensureCert(cli, host);

  const ports = tailscalePorts(ctx);

  // serve 설정은 한 번에 하나씩만 바꿀 수 있어 차례로 띄운다
  for (const name of Object.keys(ports)) {
    const proc = await startServe(cli, ports[name], ctx.ports[name]);

    proc.on('exit', () => onClosed(name));
  }

  return { ...tailscaleUrls(ctx, host), phoneWarning: phoneAccessWarning(cli, status, Object.values(ports)) };
}
