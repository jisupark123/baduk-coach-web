const STATIC_PATHS = new Set(['/', '/login', '/lesson-policy', '/privacy']);

/** ID 나 토큰을 쿼리로 받는 화면 (shared/utils/paths.ts). 무엇을 받는지만 적고 값은 남기지 않는다 */
const PARAM_PATHS: Record<string, string> = {
  '/rooms': '/rooms/[id]',
  '/reports': '/reports/[id]',
  '/invite': '/invite/[token]',
};

export const isAdminPath = (pathname: string) => pathname === '/admin' || pathname.startsWith('/admin/');

/** 로그인하며 거쳐 가는 주소. 사람이 보는 화면이 아니다 */
export const isAuthPath = (pathname: string) => pathname.startsWith('/auth/');

/**
 * 주소를 화면의 모양으로 바꾼다. 방 ID 와 초대 토큰이 기록에 남지 않게 하는 관문이라, 쿼리는 받지 않고 모르는 주소는 `other` 로 남긴다.
 * 화면을 새로 만들면 여기에 더한다. `other` 가 많으면 더하지 않은 화면이 있거나 없는 주소로 들어오는 것이다.
 */
export function routePath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';

  if (STATIC_PATHS.has(path)) return path;
  if (isAdminPath(path)) return '/admin';

  return PARAM_PATHS[path] ?? 'other';
}
