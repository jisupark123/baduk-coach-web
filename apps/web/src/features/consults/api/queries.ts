import type { ConsultInput } from '@/features/consults/consult';
import { getSupabase } from '@/shared/lib/supabase/client';

export type Consult = ConsultInput & { id: string; createdAt: string };

/** 받은 상담 신청. 새 신청이 위에 온다. 관리자가 아니면 RLS 가 막아 빈 목록이 온다 */
export async function getAllConsults(): Promise<Consult[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('consult_requests')
    .select('id, name, phone, lesson, rank, available_time, wish, created_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(`상담 신청 목록을 읽지 못했습니다: ${error.message}`);

  return data.map(({ available_time, created_at, ...rest }) => ({
    ...rest,
    availableTime: available_time,
    createdAt: created_at,
  }));
}
