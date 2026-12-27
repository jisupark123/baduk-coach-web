import 'server-only';

const TIMEOUT_MS = 5000;

/** 관리 화면의 주소. Vercel 이 넣어 주는 운영 도메인을 먼저 쓰고, 없으면 신청이 들어온 주소를 쓴다 */
export function adminUrl(path: string, requestOrigin: string | null) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = host ? `https://${host}` : requestOrigin;

  return origin && URL.canParse(origin) ? new URL(path, origin).href : null;
}

/**
 * 운영자에게 Slack 으로 알린다. label 은 로그에서 어떤 알림인지 구분하는 이름이다.
 * 내용은 이미 저장됐으므로 알림이 실패해도 던지지 않는다. 웹훅 주소는 비밀값이라 로그에 남기지 않는다.
 */
export async function notifySlack(label: string, text: string) {
  // 개발 서버에서 시험한 신청은 웹훅 주소가 있어도 알리지 않는다
  if (process.env.NODE_ENV !== 'production') return;

  const url = process.env.CONSULT_SLACK_WEBHOOK_URL;

  if (!url) {
    console.warn(`CONSULT_SLACK_WEBHOOK_URL 이 없어 ${label} 알림을 보내지 않았습니다`);

    return;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) console.error(`${label} 알림을 보내지 못했습니다: HTTP ${response.status}`);
  } catch (error) {
    console.error(`${label} 알림을 보내지 못했습니다: ${error instanceof Error ? error.name : 'unknown'}`);
  }
}
