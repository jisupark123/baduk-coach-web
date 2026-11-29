import 'server-only';

import { parseBoardOp, type BoardOp } from '@/features/rooms/board/op-types';
import { createClient } from '@/shared/lib/supabase/server';

/**
 * 방의 메인 수순 전체.
 *
 * 스냅샷을 거치지 않고 op 을 통째로 읽는다 — 재생 위치를 임의로 되감을 수 있어야 하므로
 * 어차피 첫 수부터의 반상이 전부 필요하고, 수백 수 재생은 체감되지 않는다.
 * (`room_snapshots` 는 훨씬 긴 기보를 다루게 될 때를 위해 스키마만 열어 두었다)
 */
export async function getRoomOps(roomId: string): Promise<BoardOp[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('board_ops')
    .select('seq, actor_id, kind, payload')
    .eq('room_id', roomId)
    .order('seq', { ascending: true });

  // 오류를 빈 판으로 뭉개면 수순이 사라진 것처럼 보인다. error.tsx 로 보낸다
  if (error) throw new Error(`수순 조회 실패: ${error.message}`);

  return data?.map(parseBoardOp).filter((op): op is BoardOp => op !== null) ?? [];
}
