import type { AppEnv } from '@/features/analytics/analytics.type';

// 운영 배포가 열리는 주소. 도메인을 더하거나 바꾸면 함께 고친다 — 빠지면 손님의 기록과 Slack 알림이 모두 걸러진다.
// Slack 알림은 DB 가 거르므로 DB 의 private.is_production_origin 도 새 마이그레이션으로 같이 고친다
const PRODUCTION_HOST = /^((www\.)?hansu\.app|baduk-coach-web\.vercel\.app)$/;
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;
const BOT = /bot\b|crawler|spider|yeti|lighthouse/i;

/**
 * 어느 배포에서 온 기록인가. `pnpm dev:remote` 와 Cloudflare Pages 의 미리보기 배포도 운영 DB 에 쓸 수 있어 이 값으로 시험 기록을 가른다.
 * 빌드 환경변수는 로컬에서 띄운 배포용 빌드를 운영으로 잘못 볼 수 있어, 실제로 열린 주소로 정한다.
 */
export function resolveAppEnv(hostname: string): AppEnv {
  if (PRODUCTION_HOST.test(hostname)) return 'production';

  return LOCAL_HOST.test(hostname) ? 'development' : 'preview';
}

/** 화면을 실행하는 검색 로봇. 방문이 적은 동안에는 몇 번만 섞여도 수치가 흔들린다 */
export const isBot = (userAgent: string) => BOT.test(userAgent);

/** 손가락으로 쓰는 기기를 휴대폰·태블릿으로 본다. 창을 좁힌 컴퓨터와 섞이지 않게 너비로 정하지 않는다 */
export const resolveDevice = () => (window.matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop');
