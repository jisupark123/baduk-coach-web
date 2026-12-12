/**
 * 마이그레이션 판정 로직 — 파일·네트워크를 건드리지 않는 순수 함수만 둔다(migrate.spec.mjs 로 검증, apps/server 의 `pnpm test`).
 * 운영 적용은 migrate-prod.mjs, 로컬 적용은 stack.mjs 의 `migrate`가 이 결과대로 Supabase CLI 를 부른다.
 */
import { createHash } from 'node:crypto';

/** `20261209120000_member_color_palette.sql` → `{ version, name }`. 형식이 다르면 null(CLI 도 무시하는 파일). */
export function parseMigrationFile(file) {
  const match = /^(\d+)_(.+)\.sql$/.exec(file);

  return match ? { version: match[1], name: match[2] } : null;
}

/**
 * 로컬 마이그레이션 파일과 원격 적용 이력을 비교한다.
 * - pending: 로컬에만 있는 것(적용 대상). 버전 순.
 * - remoteOnly: 원격에만 있는 것. 있으면 이력이 어긋난 상태라 `db push`가 거부하므로 적용하지 않는다.
 *
 * @param {{ file: string, sql: string }[]} local supabase/migrations 의 파일 이름과 내용
 * @param {{ version: string, name?: string }[]} remote 원격 `supabase_migrations.schema_migrations` 이력
 */
export function diffMigrations(local, remote) {
  const remoteVersions = new Set(remote.map((m) => m.version));
  const parsed = local
    .map(({ file, sql }) => {
      const meta = parseMigrationFile(file);

      return meta ? { ...meta, file, sql } : null;
    })
    .filter(Boolean);
  const localVersions = new Set(parsed.map((m) => m.version));

  return {
    pending: parsed.filter((m) => !remoteVersions.has(m.version)).sort((a, b) => a.version.localeCompare(b.version)),
    remoteOnly: remote.filter((m) => !localVersions.has(m.version)).sort((a, b) => a.version.localeCompare(b.version)),
  };
}

/**
 * 확인 토큰 — 미적용 마이그레이션의 파일 이름과 SQL 로 만든다. `--plan`으로 본 뒤 대상이 바뀌면(파일 추가·수정) 토큰이 달라져
 * `--apply=<토큰>`이 거부된다. 본 것과 다른 내용이 운영에 들어가지 않게 하는 장치.
 */
export function planToken(pending) {
  const payload = JSON.stringify(pending.map(({ file, sql }) => ({ file, sql })));

  return createHash('sha256').update(payload).digest('hex').slice(0, 12);
}

/** Supabase CLI 인자가 `db push`인가. 전역 플래그가 앞에 와도(`--debug db push`, `--workdir . db push`) 잡는다. */
export function isDbPush(args) {
  const positional = args.filter((arg) => !arg.startsWith('-'));

  return positional.some((arg, index) => arg === 'db' && positional[index + 1] === 'push');
}

/** Supabase project ref 형식(소문자 20자). 로컬 스택의 project_id(`baduk-coach-web`)가 섞여 들어오는 것을 막는다. */
export function isProjectRef(value) {
  return /^[a-z]{20}$/.test(value);
}
