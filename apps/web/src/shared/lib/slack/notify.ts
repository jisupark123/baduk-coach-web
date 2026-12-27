import 'server-only';

const TIMEOUT_MS = 5000;

/** 채널마다 웹훅 주소를 담는 환경변수. 무엇을 어디로 보내는지는 README.md 에 있다 */
const WEBHOOK_ENV = {
  request: 'CONSULT_SLACK_WEBHOOK_URL',
  event: 'EVENT_LOG_SLACK_WEBHOOK_URL',
  error: 'ERROR_LOG_SLACK_WEBHOOK_URL',
} as const;

export type SlackChannel = keyof typeof WEBHOOK_ENV;

type SlackNotice = {
  channel: SlackChannel;
  /** 로그에서 어떤 알림인지 구분하는 이름 */
  label: string;
  text: string;
  /** 관리자나 운영이 아닌 곳의 행동인가 (features/auth 의 isInternalRequest) */
  isInternal: boolean;
};

/** 관리 화면의 주소. Vercel 이 넣어 주는 운영 도메인을 먼저 쓰고, 없으면 신청이 들어온 주소를 쓴다 */
export function adminUrl(path: string, requestOrigin: string | null) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const origin = host ? `https://${host}` : requestOrigin;

  return origin && URL.canParse(origin) ? new URL(path, origin).href : null;
}

/**
 * 운영자에게 Slack 으로 알린다. 손님의 행동만 알리며, 거르는 일은 여기서만 한다.
 * 내용은 이미 저장됐으므로 알림이 실패해도 던지지 않는다. 웹훅 주소는 비밀값이라 로그에 남기지 않는다.
 */
export async function notifySlack({ channel, label, text, isInternal }: SlackNotice) {
  // 개발 서버에서 시험한 신청은 웹훅 주소가 있어도 알리지 않는다
  if (process.env.NODE_ENV !== 'production' || isInternal) return;

  const url = process.env[WEBHOOK_ENV[channel]];

  if (!url) {
    console.warn(`${WEBHOOK_ENV[channel]} 이 없어 ${label} 알림을 보내지 않았습니다`);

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

/**
 * 방문자가 보낸 것을 저장하지 못했다고 로그와 Slack 에 남긴다. 응답한 뒤에 보내도록 `after` 안에서 부른다.
 * 적은 내용이 섞일 수 있는 오류 메시지는 받지 않고 코드만 받는다. DB 에 닿지도 못했으면 코드가 비어 있다.
 */
export function notifySaveFailure(label: string, code: string, isInternal: boolean) {
  const reason = code || '코드 없음 (DB 에 연결하지 못했을 수 있어요)';

  console.error(`${label}을 저장하지 못했습니다: ${reason}`);

  return notifySlack({
    channel: 'error',
    label: `${label} 저장 실패`,
    text: `${label}을 저장하지 못했어요. 손님은 다시 시도해 달라는 안내를 봤어요.\n\n• 오류 코드: ${reason}`,
    isInternal,
  });
}
