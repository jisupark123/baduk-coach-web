// 주소를 해석하는 데만 쓰는 가짜 출처. 결과에는 남지 않는다
const BASE = 'http://internal.invalid';

/**
 * 로그인 뒤 돌아갈 경로. open redirect 방지 규칙 — 우리 사이트의 경로만 남기고, 아니면 홈(`/`)으로 바꾼다.
 * 로그인 페이지 · OAuth 콜백 · QA 로그인이 같은 규칙을 써야 하므로 한곳에 둔다.
 *
 * 이동은 브라우저가 한다. 브라우저는 `/\evil.com` 도 `//evil.com` 으로 읽으므로 글자가 아니라 해석한 결과로 판정한다.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next?.startsWith('/') || !URL.canParse(next, BASE)) return '/';

  const { origin, pathname, search, hash } = new URL(next, BASE);

  // `/.//evil.com` 은 해석하면 `//evil.com` 이 된다
  return origin === BASE && !pathname.startsWith('//') ? `${pathname}${search}${hash}` : '/';
}
