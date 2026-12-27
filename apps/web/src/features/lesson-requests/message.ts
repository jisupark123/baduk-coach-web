import { kindLabel, type LessonRequestInput } from '@/features/lesson-requests/lesson-request';
import { escapeSlack } from '@/shared/lib/slack/escape';

/** Slack 으로 보낼 수 있는 요청 내용. 이름과 전화번호를 빼 둔 타입이라 실수로 넣을 수 없다 */
export type LessonRequestSummary = Pick<LessonRequestInput, 'kind' | 'lesson'> & { hasDetail: boolean };

/** 새 요청 알림의 본문. 사유에는 건강 같은 사정이 적힐 수 있어, 적었는지만 알리고 내용은 관리 화면에서 본다 */
export function buildLessonRequestMessage({ kind, lesson, hasDetail }: LessonRequestSummary, link: string | null) {
  return [
    '새 수업 변경·취소·환불 요청이 들어왔어요.',
    '',
    `• 요청 종류: ${kindLabel(kind)}`,
    `• 어떤 수업: ${escapeSlack(lesson)}`,
    `• 희망 일시나 사유: ${hasDetail ? '적었어요 (관리 화면에서 확인)' : '-'}`,
    '',
    link ? `<${link}|요청 내역 보기>` : '관리 화면에서 확인해 주세요.',
  ].join('\n');
}
