/**
 * ID 나 토큰이 들어가는 화면의 주소.
 *
 * 정적 파일로 배포하므로 `/rooms/<id>` 처럼 미리 알 수 없는 경로는 만들 수 없다. 화면은 하나만 두고 값은 쿼리로 받는다.
 * 화면을 더하면 방문 기록의 주소(features/analytics/route-path.ts)도 함께 고친다.
 */
export const roomPath = (id: string) => `/rooms?id=${encodeURIComponent(id)}`;
export const invitePath = (token: string) => `/invite?token=${encodeURIComponent(token)}`;
export const reportPath = (id: string) => `/reports?id=${encodeURIComponent(id)}`;
export const reportEditPath = (id: string) => `/admin/reports/edit?id=${encodeURIComponent(id)}`;

/** 로그인하고 `next` 로 돌아온다 */
export const loginPath = (next: string) => `/login?next=${encodeURIComponent(next)}`;

/** 로그인에 실패했거나 취소했을 때. 다시 로그인하면 원래 가려던 `next` 로 간다 */
export const loginFailedPath = (next: string) => `${loginPath(next)}&error=auth`;
