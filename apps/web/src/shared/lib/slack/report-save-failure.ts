import { getSupabase } from '@/shared/lib/supabase/client';

/** DB 의 report_save_failure 가 받는 종류와 맞춘다 */
type SaveKind = 'consult' | 'lesson_request' | 'launch_alert';

/**
 * 방문자가 보낸 것을 저장하지 못했다고 운영자에게 알린다. 기다리지 않고, 알리지 못해도 던지지 않는다.
 * 적은 내용이 섞일 수 있는 오류 메시지는 보내지 않고 코드만 보낸다.
 */
export function reportSaveFailure(kind: SaveKind, code: string) {
  console.error(`저장하지 못했습니다 (${kind}): ${code || '코드 없음'}`);
  void getSupabase()
    .rpc('report_save_failure', { p_kind: kind, p_code: code })
    .then(undefined, () => undefined);
}
