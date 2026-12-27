import { type ConsultInput, parseConsult } from '@/features/consults/consult';
import { queryClient } from '@/shared/lib/query-client';
import { reportSaveFailure } from '@/shared/lib/slack/report-save-failure';
import { getSupabase } from '@/shared/lib/supabase/client';

export type ConsultError = 'phone' | 'invalid' | 'failed';

/** 상담 신청을 저장한다. 운영자에게는 DB 가 알린다(shared/lib/slack/README.md). 방문자는 읽을 수 없으므로 저장한 행을 돌려받지 않는다 */
export async function submitConsult(input: ConsultInput): Promise<{ ok: true } | { ok: false; error: ConsultError }> {
  const parsed = parseConsult(input);

  if (!parsed.ok) return parsed;

  const { name, phone, lesson, rank, availableTime, wish } = parsed.value;
  const supabase = getSupabase();
  const { error } = await supabase
    .from('consult_requests')
    .insert({ name, phone, lesson, rank, available_time: availableTime, wish });

  if (error) {
    reportSaveFailure('consult', error.code);

    return { ok: false, error: 'failed' };
  }

  return { ok: true };
}

/** 신청을 지운다. 관리자인지는 RLS 가 판정한다. 막히면 0행이 되므로 지운 행을 돌려받아 확인한다 */
export async function deleteConsult(id: string): Promise<{ ok: true } | { ok: false; error: 'failed' }> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('consult_requests').delete().eq('id', id).select('id').maybeSingle();

  if (error || !data) return { ok: false, error: 'failed' };

  await queryClient.invalidateQueries({ queryKey: ['admin', 'consults'] });

  return { ok: true };
}
