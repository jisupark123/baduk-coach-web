/**
 * 체크아웃(메인·worktree)별 로컬 개발 환경 정보 — slot·slug·포트·Supabase 프로젝트 ID 규칙을 맡는다.
 * dev.mjs(한 번에 띄우기)·local-env.mjs(앱 env)·worktree.mjs(생성·정리)와 서버의 apps/server/scripts/stack.mjs(로컬 Supabase 스택)가 함께 쓴다.
 * 규칙은 docs/LOCAL_DEV.md.
 *
 * - 정본은 worktree 루트의 `.worktree.json`(gitignored 실파일)이다: `{ slot, slug, projectId }`.
 *   포트는 slot 에서 계산한다(portsForSlot). 메인 worktree 는 파일 없이 slot 0 = apps/server/supabase/config.toml 의 고정 포트다.
 * - worktree 마다 Supabase 스택을 통째로 따로 띄운다(프로젝트 ID 가 다르면 컨테이너·볼륨 이름이 달라진다).
 *   apps/server/supabase/config.toml 은 그대로 두고, CLI 가 읽는 `SUPABASE_*` 환경변수로 프로젝트 ID·포트만 덮어쓴다(local-env.mjs 의 stackEnv).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const INFO_FILE = '.worktree.json';
/** 웹(Next) 프로젝트 폴더 — 레포 루트 기준. `next` 실행 위치이자 웹 env(`.env.local`)가 있는 곳이다. */
export const WEB_DIR = 'apps/web';
/** 서버 프로젝트 폴더 — 레포 루트 기준. Supabase 프로젝트(`supabase/`)·Supabase CLI·스택 env(`.env.local`)가 있는 곳이다. */
export const SERVER_DIR = 'apps/server';
/** Supabase CLI 가 스택의 컨테이너·볼륨에 붙이는 프로젝트 라벨 */
export const PROJECT_LABEL = 'com.supabase.cli.project';
/** 메인 worktree 의 Supabase 프로젝트 ID(= apps/server/supabase/config.toml 의 project_id). 컨테이너·볼륨 이름에 붙는다. */
export const MAIN_PROJECT_ID = 'baduk-coach-web';
/** worktree 스택의 프로젝트 ID 접두사. 뒤에 slug 가 붙는다. */
export const WORKTREE_PROJECT_PREFIX = `${MAIN_PROJECT_ID}-wt-`;
/**
 * Supabase CLI 가 컨테이너·볼륨 이름과 라벨에 쓰는 프로젝트 ID 길이 상한. 더 길면 CLI 가 뒤를 잘라 붙여,
 * `.worktree.json`의 프로젝트 ID 와 실제 컨테이너·라벨이 어긋난다(apps/web/docs/KNOWN_ISSUES.md).
 */
export const MAX_PROJECT_ID_LENGTH = 40;
/** slug 길이 상한. slug 가 겹칠 때 붙이는 `_<slot>`(최대 3자) 자리를 남겨 프로젝트 ID 가 상한을 넘지 않게 한다. */
export const MAX_SLUG_LENGTH = MAX_PROJECT_ID_LENGTH - WORKTREE_PROJECT_PREFIX.length - 3;
/**
 * 메인 worktree 의 포트(= slot 0). web 은 Next dev 서버, relay 는 커서 릴레이 서버(apps/server/src), 나머지는
 * apps/server/supabase/config.toml 의 값과 같다. 같은 머신의 doda(543xx·3000·5173·5555·8081, worktree 는 200xx)와 겹치지 않는 대역이다.
 */
export const MAIN_PORTS = { web: 3100, relay: 3101, api: 55321, db: 55322, studio: 55323, mail: 55324, shadow: 55320 };
/** slot 상한. 포트 블록이 30010~30995 안에 들어간다. */
export const MAX_SLOT = 99;
/**
 * worktree 마다 실파일로 두는 env 오버라이드. 메인의 `.env*`를 symlink 로 연결할 때 이 이름은 건너뛴다.
 * - .envrc: direnv 가 읽는다. 메인 `.envrc`를 불러온 뒤 그 worktree 의 `SUPABASE_*`를 덮어써, `supabase` 를 직접 불러도 자기 스택을 보게 한다.
 */
export const OVERRIDE_FILES = ['.envrc'];

/** slot → 포트. slot N 은 `30000 + N*10` 블록을 쓴다. */
export function portsForSlot(slot) {
  if (slot === 0) return { ...MAIN_PORTS };

  const base = 30000 + slot * 10;

  return { web: base, api: base + 1, db: base + 2, studio: base + 3, mail: base + 4, shadow: base + 5, relay: base + 6 };
}

/**
 * 브랜치명 → 프로젝트 ID·컨테이너 이름에 쓰는 slug(`[a-z0-9_]`). MAX_SLUG_LENGTH 를 넘으면 앞부분 + 해시 4자로 줄인다
 * (프로젝트 ID 가 CLI 의 길이 상한을 넘지 않게 — 넘으면 잘린 이름으로 컨테이너가 만들어진다).
 */
export function slugify(branch) {
  let slug = branch
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!slug) slug = 'wt';

  if (slug.length > MAX_SLUG_LENGTH) {
    const hash = createHash('sha1').update(branch).digest('hex').slice(0, 4);

    slug = `${slug.slice(0, MAX_SLUG_LENGTH - 5).replace(/_+$/, '')}_${hash}`;
  }

  return slug;
}

/** git 을 불러 stdout 을 trim 해 돌려준다. 실패하면 throw. options 는 execFileSync 옵션(cwd 등)에 얹는다. */
export function git(args, options = {}) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options }).trim();
}

/** docker 출력의 빈 줄을 뺀 줄 목록. 실패하면 throw(stderr 는 터미널에 내지 않고 오류에 담긴다). */
export function dockerLines(args) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    .split('\n')
    .filter(Boolean);
}

/** git worktree list --porcelain 의 첫 항목이 메인 worktree 다. */
export function listWorktrees(cwd = process.cwd()) {
  const entries = [];
  let current;

  for (const line of git(['worktree', 'list', '--porcelain'], { cwd }).split('\n')) {
    if (line.startsWith('worktree ')) {
      current = { path: line.slice('worktree '.length) };
      entries.push(current);
    } else if (line.startsWith('branch ')) {
      current.branch = line.slice('branch refs/heads/'.length);
    } else if (line === 'detached') {
      current.branch = '(detached)';
    }
  }

  return entries;
}

export function readInfo(root) {
  const path = join(root, INFO_FILE);

  if (!existsSync(path)) return null;

  return JSON.parse(readFileSync(path, 'utf8'));
}

export function writeInfo(root, info) {
  writeFileSync(join(root, INFO_FILE), `${JSON.stringify(info, null, 2)}\n`);
}

/**
 * 현재 위치의 개발 환경. 메인이면 slot 0, worktree 면 `.worktree.json` 정보.
 * worktree 인데 정보가 없으면 info·ports·projectId 가 null 이다(`git worktree add`로 직접 만든 worktree — `pnpm -w wt enable` 필요).
 */
export function context(cwd = process.cwd()) {
  const root = git(['rev-parse', '--show-toplevel'], { cwd });
  const mainRoot = listWorktrees(cwd)[0].path;
  const isMain = root === mainRoot;
  const info = isMain ? null : readInfo(root);
  const ports = isMain ? portsForSlot(0) : info ? portsForSlot(info.slot) : null;
  const projectId = isMain ? MAIN_PROJECT_ID : (info?.projectId ?? null);

  return { root, mainRoot, isMain, info, ports, projectId };
}

/** 전용 개발 환경이 없는 worktree 면 안내하고 끝낸다. */
export function requireContext(cwd = process.cwd()) {
  const ctx = context(cwd);

  if (!ctx.isMain && !ctx.info) {
    console.error('❌ 이 worktree 에는 전용 개발 환경이 없습니다. `pnpm -w wt enable`로 먼저 붙이세요.');
    process.exit(1);
  }

  return ctx;
}
