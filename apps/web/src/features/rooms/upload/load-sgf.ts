'use client';

import { Move, Stone, standardRuleGameSgfFormatter } from '@dodagames/go';

import type { BoardOp } from '@/features/rooms/board/op-types';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 승인된 SGF 를 메인 수순으로 적재한다.
 *
 * 파싱은 **방장 브라우저**에서 한다 — `@dodagames/go` 는 React UI 를 함께 내보내므로
 * 서버 컴포넌트(빌드 때 실행된다)에서 부를 수 없다(`op-types.ts` 의 같은 이유).
 * 펼친 op 배열만 `load_sgf_game` RPC 로 넘기고, 승인·교체·초기화는 DB 가 한 트랜잭션으로 처리한다.
 */

/** union 의 멤버마다 키를 뺀다. 그냥 `Omit` 은 union 을 한 객체로 뭉개 kind 와 payload 의 짝을 잃는다 */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * board_ops 에 그대로 들어갈 한 수. SQL 의 kind CHECK 와 값이 일치해야 한다.
 * seq · actor_id 는 `load_sgf_game` 이 채우므로 `BoardOp` 에서 뺀 모양이다
 */
type SgfOp = OmitEach<BoardOp, 'seq' | 'actorId'>;

export type SgfLoadError = 'not_found' | 'parse' | 'board_size' | 'setup_stones' | 'empty' | 'not_pending' | 'rpc';

export const SGF_LOAD_ERROR_MESSAGE: Record<SgfLoadError, string> = {
  not_found: '업로드 요청을 찾을 수 없습니다. 이미 처리된 요청일 수 있습니다.',
  parse: 'SGF 를 읽지 못했습니다. 파일을 확인해 주세요.',
  board_size: '이 복기실과 판 크기가 다른 기보입니다.',
  setup_stones: '치석·초기 배치가 있는 기보는 아직 불러올 수 없습니다.',
  empty: '수순이 없는 기보입니다.',
  not_pending: '이미 처리된 요청입니다.',
  rpc: '기보를 불러오지 못했습니다. 다시 시도해 주세요.',
};

type ParseResult = { ok: true; ops: SgfOp[]; meta: Record<string, unknown> } | { ok: false; error: SgfLoadError };

/**
 * 루트 노드의 SGF 속성(`DT`·`PB`·`PW`·`RE` 등) 값을 뽑는다. `Game` 이 대국자·결과·날짜를 노출하지 않아 원문에서 직접 읽는다.
 * 첫 착수 노드(`;B[`/`;W[`) 이전 구간만 대상으로 삼아 착수 좌표를 잘못 집지 않게 하고,
 * 식별자 앞에 다른 대문자가 붙은 속성(`APB[` 등)에는 매치하지 않는다.
 * 값 안의 이스케이프(`\]`, `\\`)는 풀어서 돌려준다. 값이 없으면 `null`.
 */
export function extractRootProperty(content: string, ident: string): string | null {
  const firstMoveIndex = content.search(/;[BW]\[/);
  const rootSegment = firstMoveIndex === -1 ? content : content.slice(0, firstMoveIndex);
  const match = rootSegment.match(new RegExp(`(?<![A-Z])${ident}\\[((?:\\\\.|[^\\]\\\\])*)\\]`));

  return match ? match[1]!.replace(/\\(.)/g, '$1') : null;
}

/** SGF 원문 → op 배열. 순수 함수라 따로 테스트한다 */
export function parseSgfGame(content: string, boardSize: number): ParseResult {
  let game;

  try {
    game = standardRuleGameSgfFormatter.parse(content);
  } catch {
    return { ok: false, error: 'parse' };
  }

  // 판 크기는 방 생성 시 고정된다. 다른 크기를 얹으면 좌표가 통째로 어긋난다
  if (game.dimension !== boardSize) return { ok: false, error: 'board_size' };

  // 초기 배치(AB/AW)를 담을 op kind 가 아직 없다. 조용히 버리면 반상이 틀린 채로 굳는다
  const setupStones = game.initialBoard.countStones(Stone.BLACK) + game.initialBoard.countStones(Stone.WHITE);

  if (setupStones > 0) return { ok: false, error: 'setup_stones' };

  const ops: SgfOp[] = game.history.moves.map((move) =>
    Move.isPass(move)
      ? { kind: 'pass', payload: { stone: move.stone } }
      : { kind: 'play', payload: { y: move.y, x: move.x, stone: move.stone } },
  );

  if (ops.length === 0) return { ok: false, error: 'empty' };

  return {
    ok: true,
    ops,
    meta: {
      player_black: extractRootProperty(content, 'PB'),
      player_white: extractRootProperty(content, 'PW'),
      result: extractRootProperty(content, 'RE'),
      komi: game.komi,
      date: extractRootProperty(content, 'DT'),
      total_moves: ops.length,
    },
  };
}

type LoadResult = { ok: true; total: number } | { ok: false; error: SgfLoadError };

export async function loadSgfIntoRoom({
  roomId,
  requestId,
  boardSize,
}: {
  roomId: string;
  requestId: string;
  boardSize: number;
}): Promise<LoadResult> {
  const supabase = getSupabase();

  // 원문은 페이로드로 흘리지 않는다 — id 만 받아 각자 SELECT 한다 (notify_upload_request 와 같은 규약)
  const { data } = await supabase
    .from('room_upload_requests')
    .select('file_name, sgf_content')
    .eq('id', requestId)
    .eq('status', 'pending')
    .maybeSingle();

  if (!data) return { ok: false, error: 'not_found' };

  const parsed = parseSgfGame(data.sgf_content, boardSize);

  if (!parsed.ok) return parsed;

  const { error } = await supabase.rpc('load_sgf_game', {
    p_room_id: roomId,
    p_request_id: requestId,
    p_ops: parsed.ops,
    p_meta: { ...parsed.meta, file_name: data.file_name },
  });

  if (error) return { ok: false, error: error.message.includes('not_pending') ? 'not_pending' : 'rpc' };

  return { ok: true, total: parsed.ops.length };
}
