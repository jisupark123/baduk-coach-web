'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { after } from 'next/server';

import { isInternalRequest } from '@/features/auth/api/internal-request';
import { notifyConsult } from '@/features/consults/api/notify';
import { type ConsultInput, parseConsult } from '@/features/consults/consult';
import { notifySaveFailure } from '@/shared/lib/slack/notify';
import { createClient } from '@/shared/lib/supabase/server';

export type ConsultError = 'phone' | 'invalid' | 'failed';

/** 상담 신청을 저장하고 운영자에게 알린다. 방문자는 읽을 수 없으므로 저장한 행을 돌려받지 않는다 */
export async function submitConsult(input: ConsultInput): Promise<{ ok: true } | { ok: false; error: ConsultError }> {
  const parsed = parseConsult(input);

  if (!parsed.ok) return parsed;

  const { name, phone, lesson, rank, availableTime, wish } = parsed.value;
  const supabase = await createClient();
  const { error } = await supabase
    .from('consult_requests')
    .insert({ name, phone, lesson, rank, available_time: availableTime, wish });

  if (error) {
    after(async () => notifySaveFailure('상담 신청', error.code, await isInternalRequest()));

    return { ok: false, error: 'failed' };
  }

  const origin = (await headers()).get('origin');

  // 신청한 사람이 알림을 기다리지 않게 응답한 뒤에 보낸다
  after(async () => notifyConsult({ lesson, rank, availableTime, wish }, origin, await isInternalRequest()));

  return { ok: true };
}

/** 신청을 지운다. 관리자인지는 RLS 가 판정한다. 막히면 0행이 되므로 지운 행을 돌려받아 확인한다 */
export async function deleteConsult(id: string): Promise<{ ok: true } | { ok: false; error: 'failed' }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('consult_requests').delete().eq('id', id).select('id').maybeSingle();

  if (error || !data) return { ok: false, error: 'failed' };

  revalidatePath('/admin/consults');

  return { ok: true };
}
