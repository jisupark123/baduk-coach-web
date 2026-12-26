import { getSupabase } from '@/shared/lib/supabase/client';

// DB 의 phone CHECK 와 맞춘다 (report_launch_alerts)
const MOBILE_PHONE = /^01[016789]\d{7,8}$/;

/** 문자를 받을 수 있는 휴대폰 번호면 숫자만 남겨 돌려주고, 아니면 null */
export function normalizePhone(input: string) {
  const digits = input.replace(/[\s.-]/g, '').replace(/^\+82\(?0?\)?/, '0');

  return MOBILE_PHONE.test(digits) ? digits : null;
}

/** 출시 안내를 받을 번호를 남긴다. 익명으로 세는 수요 기록과 이어지지 않게 visit_id 는 보내지 않는다 */
export async function requestLaunchAlert(phone: string, planId: string, reports: number) {
  const { error } = await getSupabase().rpc('request_report_launch_alert', {
    p_phone: phone,
    p_plan_id: planId,
    p_reports: reports,
  });

  if (error) throw error;
}
