import 'server-only';

import { buildConsultMessage, type ConsultSummary } from '@/features/consults/message';
import { adminUrl, notifySlack } from '@/shared/lib/slack/notify';

/** 새 신청이 왔다고 Slack 에 알린다. 이름과 전화번호는 보내지 않는다 — 관리 화면에서만 본다 */
export function notifyConsult(summary: ConsultSummary, requestOrigin: string | null, isInternal: boolean) {
  return notifySlack({
    channel: 'request',
    label: '상담 신청',
    text: buildConsultMessage(summary, adminUrl('/admin/consults', requestOrigin)),
    isInternal,
  });
}
