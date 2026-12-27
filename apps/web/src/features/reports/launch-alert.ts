import { validateSgf } from '@/features/rooms/sgf';

// DB 의 phone CHECK 와 맞춘다 (report_launch_alerts)
const MOBILE_PHONE = /^01[016789]\d{7,8}$/;

/** 문자를 받을 수 있는 휴대폰 번호면 숫자만 남겨 돌려주고, 아니면 null */
export function normalizePhone(input: string) {
  const digits = input.replace(/[\s.-]/g, '').replace(/^\+82\(?0?\)?/, '0');

  return MOBILE_PHONE.test(digits) ? digits : null;
}

export type LaunchAlertInput = { phone: string; planId: string; reports: number; sgf: string };

type ParseResult = { ok: true; value: LaunchAlertInput } | { ok: false; error: 'phone' | 'invalid' };

/** 신청 내용을 다듬고 확인한다. 서버 액션의 인자는 밖에서 온 값이라 타입을 믿지 않는다. 상품은 DB 의 CHECK 가 확인한다 */
export function parseLaunchAlert(input: unknown): ParseResult {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'invalid' };

  const { phone, planId, reports, sgf } = input as Record<string, unknown>;

  if (typeof planId !== 'string' || typeof reports !== 'number' || typeof sgf !== 'string') {
    return { ok: false, error: 'invalid' };
  }
  // 파일 이름은 화면에서 이미 확인했고 저장하지 않는다
  if (validateSgf('report.sgf', sgf) !== null) return { ok: false, error: 'invalid' };

  const digits = typeof phone === 'string' ? normalizePhone(phone) : null;

  return digits ? { ok: true, value: { phone: digits, planId, reports, sgf } } : { ok: false, error: 'phone' };
}

/** 새 신청 알림의 본문. 번호와 기보는 보내지 않는다 */
export const buildLaunchAlertMessage = ({ planId, reports }: Pick<LaunchAlertInput, 'planId' | 'reports'>) =>
  `기보 리포트 출시 알림 신청이 들어왔어요.\n\n• 고른 상품: ${planId === 'report-trial' ? '체험 ' : ''}${reports}판`;
