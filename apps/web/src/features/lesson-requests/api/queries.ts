import 'server-only';

import { createClient } from '@/shared/lib/supabase/server';

export type LessonRequest = {
  id: string;
  kind: string;
  name: string;
  phone: string;
  lesson: string;
  detail: string;
  createdAt: string;
};

/** 받은 변경·취소·환불 요청. 새 요청이 위에 온다. 관리자인지는 부르는 쪽이 먼저 확인한다 */
export async function getAllLessonRequests(): Promise<LessonRequest[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('lesson_requests')
    .select('id, kind, name, phone, lesson, detail, created_at')
    .order('created_at', { ascending: false });

  if (error) throw new Error(`수업 요청 목록을 읽지 못했습니다: ${error.message}`);

  return data.map(({ created_at, ...rest }) => ({ ...rest, createdAt: created_at }));
}
