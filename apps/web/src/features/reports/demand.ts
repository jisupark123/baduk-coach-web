'use client';

import { getSupabase } from '@/shared/lib/supabase/client';

/** 신청 창에서 거치는 단계. DB 의 step CHECK 와 맞춘다 */
export type DemandStep = 'open' | 'file_invalid' | 'file' | 'submit';

let visitId: string | null = null;

/**
 * 기보 리포트 신청 창의 단계를 남긴다 (수요 확인용, features/reports/README.md).
 * 누구인지 알 수 있는 값과 기보는 보내지 않는다. 기록에 실패해도 신청 창은 그대로 움직여야 하므로 오류를 삼킨다.
 */
export async function recordReportDemand(planId: string, reports: number, step: DemandStep) {
  try {
    visitId ??= crypto.randomUUID();
    await getSupabase().from('report_demand_events').insert({ visit_id: visitId, plan_id: planId, reports, step });
  } catch {
    // 기록하지 못한 방문은 세지 않는다
  }
}
