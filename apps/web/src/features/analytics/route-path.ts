const STATIC_PATHS = new Set(['/', '/login', '/lesson-policy', '/privacy']);
const DYNAMIC_PATHS = ['/rooms', '/reports'] as const;

export const isAdminPath = (pathname: string) => pathname === '/admin' || pathname.startsWith('/admin/');

/**
 * 주소를 화면의 모양으로 바꾼다. 방 ID 와 초대 토큰이 기록에 남지 않게 하는 관문이라, 모르는 주소는 그대로 두지 않고 `other` 로 남긴다.
 * 화면을 새로 만들면 여기에 더한다. `other` 가 많으면 더하지 않은 화면이 있거나 없는 주소로 들어오는 것이다.
 */
export function routePath(pathname: string): string {
  const path = pathname.replace(/\/+$/, '') || '/';

  if (STATIC_PATHS.has(path)) return path;
  if (isAdminPath(path)) return '/admin';
  if (/^\/invite\/[^/]+$/.test(path)) return '/invite/[token]';

  const base = DYNAMIC_PATHS.find(
    (prefix) => path.startsWith(`${prefix}/`) && !path.slice(prefix.length + 1).includes('/'),
  );

  return base ? `${base}/[id]` : 'other';
}
