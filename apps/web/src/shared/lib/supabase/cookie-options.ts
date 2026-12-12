/**
 * 세션 쿠키 이름 오버라이드 — 로컬 개발에서만 쓴다(`pnpm dev`가 NEXT_PUBLIC_SUPABASE_COOKIE_NAME 을 넘긴다).
 *
 * 기본 이름은 Supabase URL 호스트의 첫 조각으로 정해져, 로컬 스택(`http://127.0.0.1:<포트>`)은 전부 `sb-127-auth-token` 이 된다.
 * 쿠키는 포트로 격리되지 않으므로(localhost 전체가 공유) 메인·worktree 를 동시에 띄우면 서로의 세션을 덮어쓴다.
 * 값이 없으면(운영·`pnpm dev:remote`) 빈 객체를 넘겨 기본 이름을 그대로 쓴다
 * (exactOptionalPropertyTypes 라 `cookieOptions: undefined` 는 넘길 수 없다).
 * 브라우저·서버·proxy 클라이언트가 모두 같은 값을 써야 한다.
 */
const name = process.env.NEXT_PUBLIC_SUPABASE_COOKIE_NAME;

export const cookieOptions: { name?: string } = name ? { name } : {};
