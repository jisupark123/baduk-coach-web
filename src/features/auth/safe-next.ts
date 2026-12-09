/**
 * 로그인 뒤 돌아갈 경로. open redirect 방지 규칙 — `/`로 시작하고 `//`가 아닐 때만 내부 경로로 보고, 아니면 홈(`/`).
 * 로그인 페이지 · OAuth 콜백 · QA 로그인이 같은 규칙을 써야 하므로 한곳에 둔다.
 */
export function safeNextPath(next: string | null | undefined): string {
  return next?.startsWith('/') && !next.startsWith('//') ? next : '/';
}
