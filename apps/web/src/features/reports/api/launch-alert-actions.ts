import { type LaunchAlertInput, parseLaunchAlert } from '@/features/reports/launch-alert';
import { reportSaveFailure } from '@/shared/lib/slack/report-save-failure';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 출시 안내를 받을 번호와 올린 기보를 저장한다. 운영자에게는 DB 가 알린다(shared/lib/slack/README.md).
 * 익명 방문 기록(features/analytics)과 이어지지 않게 visit_id 는 보내지 않는다.
 */
export async function submitLaunchAlert(
  input: LaunchAlertInput,
): Promise<{ ok: true } | { ok: false; error: 'phone' | 'failed' }> {
  const parsed = parseLaunchAlert(input);

  if (!parsed.ok) return { ok: false, error: parsed.error === 'phone' ? 'phone' : 'failed' };

  const { phone, planId, reports, sgf } = parsed.value;
  const { error } = await getSupabase().rpc('request_report_launch_alert', {
    p_phone: phone,
    p_plan_id: planId,
    p_reports: reports,
    p_sgf: sgf,
  });

  if (error) {
    reportSaveFailure('launch_alert', error.code);

    return { ok: false, error: 'failed' };
  }

  return { ok: true };
}
