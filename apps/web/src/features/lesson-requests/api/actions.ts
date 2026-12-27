'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { after } from 'next/server';

import { isInternalRequest } from '@/features/auth/api/internal-request';
import { type LessonRequestInput, parseLessonRequest } from '@/features/lesson-requests/lesson-request';
import { buildLessonRequestMessage } from '@/features/lesson-requests/message';
import { adminUrl, notifySaveFailure, notifySlack } from '@/shared/lib/slack/notify';
import { createClient } from '@/shared/lib/supabase/server';

export type LessonRequestError = 'phone' | 'invalid' | 'failed';

/** 변경·취소·환불 요청을 저장하고 운영자에게 알린다. 방문자는 읽을 수 없으므로 저장한 행을 돌려받지 않는다 */
export async function submitLessonRequest(
  input: LessonRequestInput,
): Promise<{ ok: true } | { ok: false; error: LessonRequestError }> {
  const parsed = parseLessonRequest(input);

  if (!parsed.ok) return parsed;

  const { kind, name, phone, lesson, detail } = parsed.value;
  const supabase = await createClient();
  const { error } = await supabase.from('lesson_requests').insert({ kind, name, phone, lesson, detail });

  if (error) {
    after(async () => notifySaveFailure('수업 요청', error.code, await isInternalRequest()));

    return { ok: false, error: 'failed' };
  }

  const origin = (await headers()).get('origin');
  const message = buildLessonRequestMessage(
    { kind, lesson, hasDetail: detail !== '' },
    adminUrl('/admin/lesson-requests', origin),
  );

  // 요청한 사람이 알림을 기다리지 않게 응답한 뒤에 보낸다
  after(async () =>
    notifySlack({ channel: 'request', label: '수업 요청', text: message, isInternal: await isInternalRequest() }),
  );

  return { ok: true };
}

/** 요청을 지운다. 관리자인지는 RLS 가 판정한다. 막히면 0행이 되므로 지운 행을 돌려받아 확인한다 */
export async function deleteLessonRequest(id: string): Promise<{ ok: true } | { ok: false; error: 'failed' }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('lesson_requests').delete().eq('id', id).select('id').maybeSingle();

  if (error || !data) return { ok: false, error: 'failed' };

  revalidatePath('/admin/lesson-requests');

  return { ok: true };
}
