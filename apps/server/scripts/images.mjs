/**
 * 로컬 Supabase 스택이 쓰는 Docker 이미지 장부 — 이 프로젝트가 "새로 내려받은" 이미지만 골라 지우고 다시 받기 위한 판정을 맡는다.
 * stack.mjs(`pnpm db:start`·`pnpm db:images*`)가 가져다 쓴다(worktree.mjs 는 스택 라벨 조회에 PROJECT_LABEL·dockerLines 만 쓴다). 규칙은 docs/LOCAL_DEV.md.
 *
 * - 장부는 메인 체크아웃의 `supabase/.temp/local-images.json`(gitignored) 하나다. worktree 도 같은 파일을 쓴다.
 *   `{ "required": ["repo:tag", ...], "owned": ["repo:tag", ...] }`
 *   - required: 마지막으로 성공한 기동에서 이 체크아웃 스택 컨테이너들이 쓴 이미지.
 *   - owned: 이 프로젝트의 스크립트가 새로 내려받은 이미지 누적 목록. 받기 직전에 로컬에 없었던 것만 넣는다 —
 *     받기 전부터 있던 이미지는 같은 머신의 다른 Supabase 프로젝트(doda 등) 것일 수 있다.
 * - 장부가 없거나 깨졌으면 `{ required: [], owned: [] }`로 본다(지울 수 있는 것이 없다 — 안전한 쪽으로 실패).
 * - 판정 함수(누락·owned 갱신·삭제 대상)는 docker 호출과 분리한 순수 함수다(images.spec.mjs, `pnpm test:scripts`).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { MAIN_PROJECT_ID, WORKTREE_PROJECT_PREFIX } from './worktree-info.mjs';

/** Supabase CLI 가 스택의 컨테이너·볼륨에 붙이는 프로젝트 라벨 */
export const PROJECT_LABEL = 'com.supabase.cli.project';

/** 장부 위치(메인 체크아웃 기준). */
export function ledgerPath(ctx) {
  return join(ctx.mainRoot, 'supabase/.temp/local-images.json');
}

// ---------------------------------------------------------------------------
// 순수 함수
// ---------------------------------------------------------------------------

/**
 * `repo:tag` 형태만 남기고 중복 제거·정렬한다. `<none>`·이미지 ID(`sha256:...`, 짧은 hex)·태그 없는 이름은 버린다 —
 * 태그로 추적할 수 없는 항목을 장부에 넣지 않기 위해서다.
 */
export function normalizeImages(list) {
  if (!Array.isArray(list)) return [];

  const refs = list
    .filter((item) => typeof item === 'string')
    .map((item) => item.trim())
    .filter((ref) => {
      if (!ref || ref.includes('<none>') || ref.startsWith('sha256:')) return false;

      // 레지스트리 호스트의 포트(`localhost:5000/x`)와 구분하려고 마지막 `/` 뒤에서 태그를 찾는다
      const name = ref.slice(ref.lastIndexOf('/') + 1);

      return name.includes(':') && !name.startsWith(':') && !name.endsWith(':');
    });

  return [...new Set(refs)].sort();
}

/** 장부 파일 내용 → `{ required, owned }`. 없거나(null) 깨졌으면 빈 장부. */
export function parseLedger(text) {
  if (typeof text !== 'string') return { required: [], owned: [] };

  try {
    const data = JSON.parse(text);

    if (!data || typeof data !== 'object' || Array.isArray(data)) return { required: [], owned: [] };

    return { required: normalizeImages(data.required), owned: normalizeImages(data.owned) };
  } catch {
    return { required: [], owned: [] };
  }
}

/** 장부 → 파일 내용 */
export function serializeLedger(ledger) {
  return `${JSON.stringify({ required: normalizeImages(ledger.required), owned: normalizeImages(ledger.owned) }, null, 2)}\n`;
}

/** required 중 로컬에 없는 이미지 */
export function missingImages(required, local) {
  const have = new Set(local);

  return normalizeImages(required).filter((ref) => !have.has(ref));
}

/**
 * 받은 뒤의 owned. 기존 owned 에 "받기 직전(before)에는 없었고, 받은 뒤(after)에는 있으며, required 에 들어 있는 이미지"만 더한다.
 * before 에 있던 이미지는 다른 프로젝트가 받은 것일 수 있으므로 절대 더하지 않는다. 기존 owned 는 지워졌어도 그대로 남긴다.
 */
export function nextOwned({ owned, before, after, required }) {
  const had = new Set(before);
  const have = new Set(after);
  const added = normalizeImages(required).filter((ref) => !had.has(ref) && have.has(ref));

  return normalizeImages([...normalizeImages(owned), ...added]);
}

/** 이 프로젝트(메인 `baduk-coach-web`·worktree `baduk-coach-web-wt-*`)의 스택 라벨인지 */
export function isProjectStack(project) {
  return project === MAIN_PROJECT_ID || (typeof project === 'string' && project.startsWith(WORKTREE_PROJECT_PREFIX));
}

/**
 * `pnpm db:images:rm`의 삭제 계획. 아래 안전장치를 모두 적용한다.
 *   1. 이 프로젝트의 스택 컨테이너(멈춘 것 포함)가 있으면 막는다(blocked.kind = 'own-stack').
 *   2. 대상은 owned ∩ local 뿐이다. owned 에 없는 이미지는 어떤 옵션으로도 대상이 되지 않는다.
 *   3. 이 프로젝트 것이 아닌 컨테이너(멈춘 것 포함)가 쓰는 이미지는 건너뛴다(태그 또는 이미지 ID 가 같으면).
 *   4. 이 프로젝트가 아닌 Supabase 프로젝트의 흔적(라벨 붙은 볼륨·컨테이너)이 있는데 그 프로젝트의 컨테이너가 하나도 떠 있지
 *      않으면, 그 프로젝트가 어떤 이미지를 쓰는지 확인할 수 없으므로 막는다(blocked.kind = 'unverifiable-project').
 *      skipSharedCheck 면 4 만 건너뛴다(2·3 은 그대로).
 *      볼륨은 DB 볼륨(`supabase_db_<프로젝트>`)만 흔적으로 센다 — DB 볼륨이 없으면 다시 띄울 스택이 없는 것이라,
 *      edge_runtime 캐시 볼륨만 남은 프로젝트 때문에 매번 막히지 않게 한다.
 *
 * @param {object} input
 * @param {string[]} input.owned 장부의 owned
 * @param {string[]} input.local 로컬 이미지(`repo:tag`)
 * @param {Record<string, string>} [input.localIds] 로컬 이미지 → 이미지 ID
 * @param {{ name: string, image: string, imageId?: string, project: string, running: boolean }[]} input.containers 모든 컨테이너
 * @param {{ name: string, project: string }[]} input.volumes 모든 볼륨
 * @param {boolean} [input.skipSharedCheck]
 * @returns {{ blocked: null | { kind: 'own-stack', stacks: { project: string, containers: string[], running: boolean }[] }
 *   | { kind: 'unverifiable-project', projects: string[] }, targets: string[], skipped: { image: string, users: string[] }[] }}
 */
export function planRemoval({ owned, local, localIds = {}, containers, volumes, skipSharedCheck = false }) {
  const ownContainers = containers.filter((c) => isProjectStack(c.project));
  const otherContainers = containers.filter((c) => !isProjectStack(c.project));

  // 2. owned ∩ local
  const have = new Set(local);
  const candidates = normalizeImages(owned).filter((ref) => have.has(ref));

  // 3. 다른 컨테이너가 쓰는 이미지는 건너뛴다
  const targets = [];
  const skipped = [];

  for (const ref of candidates) {
    const id = localIds[ref];
    const users = otherContainers
      .filter((c) => c.image === ref || (id && c.imageId && c.imageId === id))
      .map((c) => c.name)
      .sort();

    if (users.length) skipped.push({ image: ref, users });
    else targets.push(ref);
  }

  // 1. 이 프로젝트의 스택이 남아 있으면 막는다
  if (ownContainers.length) {
    const byProject = new Map();

    for (const c of ownContainers) {
      const entry = byProject.get(c.project) ?? { project: c.project, containers: [], running: false };

      entry.containers.push(c.name);
      entry.running ||= c.running;
      byProject.set(c.project, entry);
    }

    const stacks = [...byProject.values()]
      .map((s) => ({ ...s, containers: s.containers.sort() }))
      .sort((a, b) => a.project.localeCompare(b.project));

    return { blocked: { kind: 'own-stack', stacks }, targets, skipped };
  }

  // 4. 공유 여부를 확인할 수 없는 다른 Supabase 프로젝트가 있으면 막는다
  if (!skipSharedCheck) {
    const others = new Set(
      [...otherContainers, ...volumes.filter((v) => v.name.startsWith('supabase_db_'))]
        .map((r) => r.project)
        .filter((p) => p && !isProjectStack(p)),
    );
    const running = new Set(otherContainers.filter((c) => c.running && c.project).map((c) => c.project));
    const projects = [...others].filter((p) => !running.has(p)).sort();

    if (projects.length) return { blocked: { kind: 'unverifiable-project', projects }, targets, skipped };
  }

  return { blocked: null, targets, skipped };
}

/** 바이트 → Docker 와 같은 10진 단위 문자열(예: 1.61GB) */
export function formatBytes(bytes) {
  const units = ['B', 'kB', 'MB', 'GB', 'TB'];
  let value = Number(bytes) || 0;
  let unit = 0;

  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }

  return `${unit === 0 ? value : value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)}${units[unit]}`;
}

// ---------------------------------------------------------------------------
// 파일·docker 읽기(이미지·컨테이너·볼륨을 바꾸지 않는다)
// ---------------------------------------------------------------------------

export function readLedger(path) {
  return parseLedger(existsSync(path) ? readFileSync(path, 'utf8') : null);
}

export function writeLedger(path, ledger) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, serializeLedger(ledger));
}

/** docker 출력의 빈 줄을 뺀 줄 목록. 실패하면 throw(stderr 는 터미널에 내지 않고 오류에 담긴다). */
export function dockerLines(args) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    .split('\n')
    .filter(Boolean);
}

/** 로컬에 있는 이미지(`repo:tag`) */
export function localImages() {
  return normalizeImages(dockerLines(['images', '--format', '{{.Repository}}:{{.Tag}}']));
}

/** 로컬 이미지 → `{ id, size }`(size 는 바이트). 없는 이미지는 결과에 넣지 않는다. */
export function imageDetails(refs) {
  const details = {};

  for (const ref of refs) {
    const { status, stdout } = spawnSync('docker', ['image', 'inspect', '--format', '{{.Id}}\t{{.Size}}', ref], {
      encoding: 'utf8',
    });

    if (status !== 0) continue;

    const [id, size] = stdout.trim().split('\t');

    details[ref] = { id, size: Number(size) || 0 };
  }

  return details;
}

/** 이 프로젝트 ID 의 떠 있는 스택 컨테이너가 쓰는 이미지(중복 제거·정렬). 스택이 내려가 있으면 빈 배열. */
export function stackImages(projectId) {
  return normalizeImages(dockerLines(['ps', '--filter', `label=${PROJECT_LABEL}=${projectId}`, '--format', '{{.Image}}']));
}

/** 모든 컨테이너(멈춘 것 포함) — 이름·이미지 태그·이미지 ID·프로젝트 라벨·실행 여부 */
export function listContainers() {
  const rows = dockerLines([
    'ps',
    '-a',
    '--no-trunc',
    '--format',
    `{{.ID}}\t{{.Names}}\t{{.Image}}\t{{.State}}\t{{.Label "${PROJECT_LABEL}"}}`,
  ]).map((line) => {
    const [id, name, image, state, project = ''] = line.split('\t');

    return { id, name, image, running: state === 'running', project };
  });

  // `{{.Image}}`는 태그가 다른 이미지로 옮겨 가면 ID 로 바뀌므로 이미지 ID 도 함께 본다
  const imageIds = {};

  if (rows.length) {
    const { stdout } = spawnSync('docker', ['inspect', '--format', '{{.Id}}\t{{.Image}}', ...rows.map((r) => r.id)], {
      encoding: 'utf8',
    });

    for (const line of (stdout ?? '').split('\n').filter(Boolean)) {
      const [containerId, imageId] = line.split('\t');

      imageIds[containerId] = imageId;
    }
  }

  return rows.map(({ id, ...rest }) => ({ ...rest, imageId: imageIds[id] }));
}

/** 모든 볼륨 — 이름·프로젝트 라벨 */
export function listVolumes() {
  return dockerLines(['volume', 'ls', '--format', `{{.Name}}\t{{.Label "${PROJECT_LABEL}"}}`]).map((line) => {
    const [name, project = ''] = line.split('\t');

    return { name, project };
  });
}
