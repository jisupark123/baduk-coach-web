/**
 * QA 로그인(`/auth/qa-login`) 판정 로직 — 차단 조건과 쿼리 정규화를 순수 함수로 둔다.
 * 페이지(src/app/auth/qa-login)는 이 결과대로 로그인·리다이렉트만 한다. 사용법은 docs/QA.md.
 */

/** QA 계정 이름(`as`)을 비웠을 때 쓰는 기본값 — 방을 만드는 쪽 */
export const QA_DEFAULT_NAME = 'owner';

/**
 * QA 계정 공용 비밀번호. 로컬 스택에서만 쓰이므로 비밀이 아니다 —
 * 운영 빌드의 코드에도 담겨 누구나 볼 수 있으므로, 운영 Supabase 에 QA 계정을 만들지 않는다(페이지는 isQaLoginEnabled 가 막는다).
 * `qa-admin` 계정은 apps/server/supabase/seed.sql 이 같은 값으로 만든다 — 바꾸면 함께 바꾼다.
 */
export const QA_PASSWORD = 'next-hansu-qa-login';

/** 이름은 이메일 local part 와 닉네임에 그대로 들어간다 — 소문자·숫자·하이픈만, 길이 제한 */
const NAME_PATTERN = /^[a-z0-9-]{1,32}$/;

/** 로컬 Supabase 스택으로 보는 호스트 */
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);
/** `pnpm dev -- --tailscale`이 로컬 스택을 여는 tailnet 주소. 운영 Supabase 는 이 도메인을 쓸 수 없다 */
const TAILNET_SUFFIX = '.ts.net';

type QaLoginEnv = {
  QA_LOGIN?: string | undefined;
  NEXT_PUBLIC_SUPABASE_URL?: string | undefined;
};

/**
 * QA 로그인을 열어도 되는가 — 이중 차단. 둘 다 만족해야 연다.
 * 1. `QA_LOGIN=1`: 서버 전용 환경변수. scripts/dev/dev.mjs 가 로컬 스택용 `next dev`에만 넘긴다(`pnpm dev:remote`·운영 빌드에는 없다).
 * 2. Supabase URL 호스트가 127.0.0.1·localhost·`*.ts.net`: 누가 실수로 1번을 켜도 운영 Supabase 에 QA 계정을 만들지 않는다.
 */
export function isQaLoginEnabled(env: QaLoginEnv): boolean {
  if (env.QA_LOGIN !== '1') return false;

  try {
    const { hostname } = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '');

    return LOCAL_HOSTS.has(hostname) || hostname.endsWith(TAILNET_SUFFIX);
  } catch {
    return false;
  }
}

export type QaAccount = {
  name: string;
  email: string;
  /** 가입 메타데이터 `name` — handle_new_user 트리거가 profiles.nickname 으로 옮긴다 */
  nickname: string;
};

/** `as` → QA 계정. 비우면 기본 이름, 규칙에 맞지 않으면 null */
export function qaAccount(as: string | null): QaAccount | null {
  const name = as === null || as === '' ? QA_DEFAULT_NAME : as;

  if (!NAME_PATTERN.test(name)) return null;

  return { name, email: `qa-${name}@next-hansu.test`, nickname: `QA ${name}` };
}
