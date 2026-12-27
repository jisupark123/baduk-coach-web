'use server';

import { after } from 'next/server';

import { isInternalRequest } from '@/features/auth/api/internal-request';
import { buildLaunchAlertMessage, type LaunchAlertInput, parseLaunchAlert } from '@/features/reports/launch-alert';
import { notifySaveFailure, notifySlack } from '@/shared/lib/slack/notify';
import { createClient } from '@/shared/lib/supabase/server';

/**
 * 출시 안내를 받을 번호와 올린 기보를 저장하고 운영자에게 알린다.
 * 익명 방문 기록(features/analytics)과 이어지지 않게 visit_id 는 받지 않는다.
 */
export async function submitLaunchAlert(
  input: LaunchAlertInput,
): Promise<{ ok: true } | { ok: false; error: 'phone' | 'failed' }> {
  const parsed = parseLaunchAlert(input);

  if (!parsed.ok) return { ok: false, error: parsed.error === 'phone' ? 'phone' : 'failed' };

  const { phone, planId, reports, sgf } = parsed.value;
  const isInternal = await isInternalRequest();
  const supabase = await createClient();
  const { error } = await supabase.rpc('request_report_launch_alert', {
    p_phone: phone,
    p_plan_id: planId,
    p_reports: reports,
    p_sgf: sgf,
    p_is_internal: isInternal,
  });

  if (error) {
    after(() => notifySaveFailure('출시 알림 신청', error.code, isInternal));

    return { ok: false, error: 'failed' };
  }

  after(() =>
    notifySlack({
      channel: 'event',
      label: '출시 알림 신청',
      text: buildLaunchAlertMessage({ planId, reports }),
      isInternal,
    }),
  );

  return { ok: true };
}
