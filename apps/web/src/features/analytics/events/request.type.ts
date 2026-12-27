import type { PlanProps } from '@/features/analytics/events/home.type';
import type { ConsultError } from '@/features/consults/api/actions';
import type { LessonRequestError } from '@/features/lesson-requests/api/actions';
import type { LessonRequestKind } from '@/features/lesson-requests/lesson-request';
import type { SgfValidationError } from '@/features/rooms/sgf';

/**
 * 신청과 요청. 양식에 적은 내용은 무엇도 싣지 않는다.
 *
 * 신청 수는 DB 에도 있지만, 어디서 온 방문이 신청까지 갔는지는 여기서만 이어진다.
 * 출시 알림 번호를 남긴 것은 기록하지 않는다 — 번호는 익명 기록과 이어지지 않게 둔다 (features/reports/README.md).
 */
export type RequestEventProps = {
  /** 상담 양식에 처음으로 무언가 적었다 */
  consult_form_started: Record<string, never>;
  /** 상담 신청을 보낸 결과. 필수 칸이 비어 브라우저가 막은 것은 오지 않는다 */
  consult_submit_result: { result: 'submitted' | ConsultError };

  /** 수업 변경·취소·환불 양식에 처음으로 무언가 적었다 */
  lesson_request_form_started: Record<string, never>;
  lesson_request_submit_result: { request_kind: LessonRequestKind; result: 'submitted' | LessonRequestError };

  /** 기보 리포트 신청 창을 열었다. 아직 팔지 않는 상품의 수요를 본다 */
  report_apply_opened: PlanProps;
  /** 신청 창에서 기보 파일을 골랐다. `ok` 가 아니면 읽지 못한 이유다 */
  report_apply_file_checked: PlanProps & { result: 'ok' | SgfValidationError };
  /** 신청 창 안의 신청 버튼을 눌렀다. 실제로 접수되지는 않는다 */
  report_apply_submitted: PlanProps;
};
