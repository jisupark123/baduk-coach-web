#!/usr/bin/env node
/**
 * 이 체크아웃의 로컬 Supabase 스택(apps/server)에 맞는 환경변수를 만든다. 서버의 스택 스크립트(apps/server/scripts)와
 * 레포 루트의 dev.mjs·worktree.mjs 가 함께 쓴다.
 *
 * - stackEnv(ctx): Supabase CLI 에 넘기는 `SUPABASE_*` 오버라이드(프로젝트 ID·포트·site_url, 로컬 Google 로그인).
 * - readStackStatus(ctx): 떠 있는 스택의 주소·키(`supabase status -o json`).
 * - appEnv(ctx, status): Next 앱이 그 스택과 이 체크아웃의 커서 릴레이를 보게 하는 `NEXT_PUBLIC_*` 값.
 * - relayEnv(ctx, status): 커서 릴레이 서버(apps/server/src)가 그 스택으로 인증·멤버 확인을 하게 하는 환경변수.
 *
 * 웹의 `.env.local`(`apps/web/.env.local`, 운영 Supabase 를 가리킨다)은 고치지 않는다. Next 는 이미 있는 환경변수를 `.env*` 파일보다 우선하므로,
 * dev.mjs 가 appEnv 를 환경변수로 실어 `next dev`를 띄우는 것만으로 로컬 스택을 본다.
 *
 * CLI 로 실행하면 appEnv 를 dotenv 형식으로 출력한다(스택이 떠 있어야 한다) — e2e·QA 도구가 같은 값을 쓸 때:
 *   pnpm dev:local-env                 # NEXT_PUBLIC_SUPABASE_URL=... 등을 출력
 *   pnpm --silent dev:local-env > .env.test.local
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

import { requireContext, SERVER_DIR } from './worktree-info.mjs';

/** 서버의 `.env.local`(`apps/server/.env.local`)에 두면 로컬 GoTrue 에 넘기는 값. 둘 다 있으면 로컬 Google 로그인을 켠다. */
const GOOGLE_KEYS = ['SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID', 'SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET'];

/** 서버 프로젝트에 설치된 Supabase CLI. 전역 설치본과 버전이 섞이지 않게 항상 이 경로로 부른다. */
export function supabaseBin(ctx) {
  return join(ctx.root, SERVER_DIR, 'node_modules/.bin/supabase');
}

/** Supabase CLI 를 부르는 위치 — `supabase/`(config.toml·마이그레이션)가 있는 서버 프로젝트 폴더. */
export function supabaseCwd(ctx) {
  return join(ctx.root, SERVER_DIR);
}

/** 이 체크아웃의 포트·프로젝트 ID 만 담은 CLI 오버라이드(비밀값 없음). worktree `.envrc`에도 이 값을 쓴다. */
export function stackPortEnv(ctx) {
  const { ports } = ctx;

  return {
    SUPABASE_PROJECT_ID: ctx.projectId,
    SUPABASE_API_PORT: String(ports.api),
    SUPABASE_DB_PORT: String(ports.db),
    SUPABASE_DB_SHADOW_PORT: String(ports.shadow),
    SUPABASE_STUDIO_PORT: String(ports.studio),
    SUPABASE_LOCAL_SMTP_PORT: String(ports.mail),
    SUPABASE_AUTH_SITE_URL: `http://localhost:${ports.web}`,
  };
}

/** Supabase CLI 를 부를 때 process.env 위에 얹는 값. */
export function stackEnv(ctx) {
  const env = stackPortEnv(ctx);
  // worktree 의 .env.local 은 메인 파일을 가리키는 symlink 라 같은 값을 읽는다
  const file = join(ctx.root, SERVER_DIR, '.env.local');
  const local = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
  const google = GOOGLE_KEYS.map((key) => process.env[key] ?? local[key]);

  if (google.every(Boolean)) {
    GOOGLE_KEYS.forEach((key, index) => {
      env[key] = google[index];
    });
    env.SUPABASE_AUTH_EXTERNAL_GOOGLE_ENABLED = 'true';
  }

  return env;
}

/** 떠 있는 스택의 주소·키. 스택이 내려가 있으면 null. */
export function readStackStatus(ctx) {
  try {
    const out = execFileSync(supabaseBin(ctx), ['status', '-o', 'json'], {
      cwd: supabaseCwd(ctx),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...stackEnv(ctx) },
    });
    // 버전에 따라 JSON 앞에 안내 문구가 붙기도 한다
    const status = JSON.parse(out.slice(out.indexOf('{')));

    return status.API_URL ? status : null;
  } catch {
    return null;
  }
}

function publishableKey(status) {
  const key = status.PUBLISHABLE_KEY ?? status.ANON_KEY;

  if (!key) throw new Error('supabase status 결과에 PUBLISHABLE_KEY 가 없습니다.');

  return key;
}

/**
 * Next 앱이 이 체크아웃의 로컬 스택을 보게 하는 값.
 * 쿠키 이름을 체크아웃마다 다르게 둔다 — 쿠키는 포트로 격리되지 않아(localhost 전체가 공유) 기본 이름(`sb-127-auth-token`)을 쓰면
 * 메인·worktree 가 서로의 세션을 덮어쓴다(apps/web/src/shared/lib/supabase/cookie-options.ts).
 * `tailscale`(tailscale.mjs 의 tailscaleUrls)을 주면 localhost 대신 tailnet 주소를 넣는다 — 폰에서 localhost 는 폰 자신이다.
 */
export function appEnv(ctx, status, tailscale = null) {
  return {
    NEXT_PUBLIC_SUPABASE_URL: tailscale?.apiUrl ?? `http://127.0.0.1:${ctx.ports.api}`,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey(status),
    NEXT_PUBLIC_SUPABASE_COOKIE_NAME: ctx.isMain ? 'sb-next-hansu-local-auth-token' : `sb-next-hansu-wt${ctx.info.slot}-auth-token`,
    // 커서 릴레이(dev.mjs 가 함께 띄운다). 연결하지 못하면 웹은 Supabase Realtime 으로 커서를 보낸다
    NEXT_PUBLIC_CURSOR_RELAY_URL: tailscale?.relayUrl ?? `ws://localhost:${ctx.ports.relay}/cursor`,
  };
}

/**
 * 커서 릴레이 서버가 이 체크아웃의 스택을 보게 하는 환경변수(apps/server/src/config.ts). Origin 은 이 체크아웃의 웹만 허용한다
 * (`tailscaleOrigin`을 주면 tailnet 에 연 웹 주소도).
 * 운영 VM 의 값은 apps/server/deploy/cloud-init.yaml 이 정한다.
 */
export function relayEnv(ctx, status, tailscaleOrigin) {
  return {
    HOST: '127.0.0.1',
    PORT: String(ctx.ports.relay),
    SUPABASE_URL: `http://127.0.0.1:${ctx.ports.api}`,
    SUPABASE_PUBLISHABLE_KEY: publishableKey(status),
    ALLOWED_ORIGINS: [`http://localhost:${ctx.ports.web}`, tailscaleOrigin].filter(Boolean).join(','),
  };
}

if (import.meta.filename === process.argv[1]) {
  const ctx = requireContext();
  const status = readStackStatus(ctx);

  if (!status) {
    console.error('❌ 로컬 Supabase 스택이 내려가 있습니다. apps/server 에서 `pnpm db:start`(또는 레포 루트에서 `pnpm dev`)로 먼저 띄우세요.');
    process.exit(1);
  }

  for (const [key, value] of Object.entries(appEnv(ctx, status))) console.log(`${key}=${value}`);
}
