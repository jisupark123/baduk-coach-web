#!/usr/bin/env node
/**
 * 커서 릴레이 서버를 단일 파일로 번들한다 → dist/server.mjs.
 * VM 에서는 npm install 없이 `node /opt/next-hansu-relay/server.mjs`로만 돌므로, 의존성(ws)까지 모두 이 파일 하나에 넣는다
 * (배포: deploy/deploy.sh, deploy/docs/operations.md).
 *
 * 사용법 (apps/server 의 package.json 스크립트):
 *   pnpm build        # 레포 루트에서는 pnpm --filter next-hansu-server build
 *
 * - 빌드 버전: git 짧은 해시. 번들에 들어가는 소스(apps/server, 계약 패키지 packages/contracts)에 커밋하지 않은 변경이 있으면 `-dirty`를 붙인다.
 *   `/healthz`가 돌려준다(src/build-info.ts).
 * - ws 는 CommonJS 라 ESM 번들 안에서 `require`(node 내장 모듈)를 부른다. ESM 에는 require 가 없으므로 배너로 만들어 넣는다.
 * - ws 의 선택적 네이티브 가속 모듈(bufferutil·utf-8-validate)은 넣지 않는다. ws 가 try/catch 로 부르므로 없으면 순수 JS 로 돈다.
 */
import { execFileSync } from 'node:child_process';
import { rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { build } from 'esbuild';

const root = join(import.meta.dirname, '..');
const outfile = join(root, 'dist/server.mjs');
/** 번들에 들어가는 레포 안 소스. 서버 자신과 TS 소스를 그대로 내보내는 계약 패키지(@next-hansu/contracts) */
const bundledSources = ['.', '../../packages/contracts'];

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function buildVersion() {
  try {
    const hash = git(['rev-parse', '--short', 'HEAD']);
    const dirty = git(['status', '--porcelain', '--', ...bundledSources]) !== '';

    return dirty ? `${hash}-dirty` : hash;
  } catch {
    return 'unknown';
  }
}

const version = buildVersion();

rmSync(join(root, 'dist'), { recursive: true, force: true });

await build({
  entryPoints: [join(root, 'src/main.ts')],
  outfile,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  tsconfig: join(root, 'tsconfig.json'),
  external: ['bufferutil', 'utf-8-validate'],
  define: { __BUILD_VERSION__: JSON.stringify(version) },
  banner: { js: "import { createRequire as __createRequire } from 'node:module';\nconst require = __createRequire(import.meta.url);" },
  legalComments: 'none',
  logLevel: 'warning',
});

console.log(`[build] ${outfile} (${statSync(outfile).size} B, version ${version})`);
