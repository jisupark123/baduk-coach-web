import { type LessonRequestInput, parseLessonRequest } from '@/features/lesson-requests/lesson-request';
import { queryClient } from '@/shared/lib/query-client';
import { reportSaveFailure } from '@/shared/lib/slack/report-save-failure';
import { getSupabase } from '@/shared/lib/supabase/client';

export type LessonRequestError = 'phone' | 'invalid' | 'failed';

/** 변경·취소·환불 요청을 저장한다. 운영자에게는 DB 가 알린다(shared/lib/slack/README.md). 방문자는 읽을 수 없으므로 저장한 행을 돌려받지 않는다 */
export async function submitLessonRequest(
  input: LessonRequestInput,
): Promise<{ ok: true } | { ok: false; error: LessonRequestError }> {
  const parsed = parseLessonRequest(input);

  if (!parsed.ok) return parsed;

  const { kind, name, phone, lesson, detail } = parsed.value;
  const supabase = getSupabase();
  const { error } = await supabase.from('lesson_requests').insert({ kind, name, phone, lesson, detail });

  if (error) {
    reportSaveFailure('lesson_request', error.code);

    return { ok: false, error: 'failed' };
  }

  return { ok: true };
}

/** 요청을 지운다. 관리자인지는 RLS 가 판정한다. 막히면 0행이 되므로 지운 행을 돌려받아 확인한다 */
export async function deleteLessonRequest(id: string): Promise<{ ok: true } | { ok: false; error: 'failed' }> {
  const supabase = getSupabase();
  const { data, error } = await supabase.from('lesson_requests').delete().eq('id', id).select('id').maybeSingle();

  if (error || !data) return { ok: false, error: 'failed' };

  await queryClient.invalidateQueries({ queryKey: ['admin', 'lesson-requests'] });

  return { ok: true };
}
