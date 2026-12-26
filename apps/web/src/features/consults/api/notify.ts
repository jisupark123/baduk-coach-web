import 'server-only';

import { buildConsultMessage, type ConsultSummary } from '@/features/consults/message';

const TIMEOUT_MS = 5000;

/** 신청 내역 화면의 주소. Vercel 이 넣어 주는 운영 도메인을 먼저 쓰고, 없으면 신청이 들어온 주소를 쓴다 */
function consultsUrl(requestOrigin: string | null) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = host ? `https://${host}` : requestOrigin;

  return origin && URL.canParse(origin) ? new URL('/admin/consults', origin).href : null;
}

/**
 * 새 신청이 왔다고 Slack 에 알린다. 이름과 전화번호는 보내지 않는다 — 관리 화면에서만 본다.
 * 신청은 이미 저장됐으므로 알림이 실패해도 던지지 않는다. 웹훅 주소는 비밀값이라 로그에 남기지 않는다.
 */
export async function notifyConsult(summary: ConsultSummary, requestOrigin: string | null) {
  // 개발 서버에서 시험한 신청은 웹훅 주소가 있어도 알리지 않는다
  if (process.env.NODE_ENV !== 'production') return;

  const url = process.env.CONSULT_SLACK_WEBHOOK_URL;

  if (!url) {
    console.warn('CONSULT_SLACK_WEBHOOK_URL 이 없어 상담 신청 알림을 보내지 않았습니다');

    return;
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: buildConsultMessage(summary, consultsUrl(requestOrigin)) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) console.error(`상담 신청 알림을 보내지 못했습니다: HTTP ${response.status}`);
  } catch (error) {
    console.error(`상담 신청 알림을 보내지 못했습니다: ${error instanceof Error ? error.name : 'unknown'}`);
  }
}
