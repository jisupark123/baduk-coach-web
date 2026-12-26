import type { ConsultInput } from '@/features/consults/consult';

/** Slack 으로 보낼 수 있는 신청 내용. 이름과 전화번호를 빼 둔 타입이라 실수로 넣을 수 없다 */
export type ConsultSummary = Omit<ConsultInput, 'name' | 'phone'>;

/** Slack 이 링크나 전체 호출(<!channel>)로 읽는 글자를 막는다. 방문자가 적은 값은 모두 거친다 */
const escapeSlack = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** 새 신청 알림의 본문. 적지 않은 항목도 비어 있다고 보여 준다 */
export function buildConsultMessage({ lesson, rank, availableTime, wish }: ConsultSummary, link: string | null) {
  return [
    '새 무료 상담 신청이 들어왔어요.',
    '',
    `• 관심 있는 수업: ${escapeSlack(lesson) || '아직 정하지 않았어요'}`,
    `• 지금 기력: ${escapeSlack(rank) || '-'}`,
    `• 수업 가능한 시간: ${escapeSlack(availableTime) || '-'}`,
    `• 배우고 싶은 것: ${escapeSlack(wish) || '-'}`,
    '',
    link ? `<${link}|신청 내역 보기>` : '관리 화면에서 확인해 주세요.',
  ].join('\n');
}
