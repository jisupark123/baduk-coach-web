/**
 * op 로그의 타입과 순수 판정.
 *
 * **`@dodagames/go` 를 import 하지 않는다.** 그 패키지는 React UI(CanvasBoard 등)를 함께 내보내므로
 * 서버 컴포넌트 그래프에 끌려 들어가면 `createContext is not a function` 으로 렌더가 통째로 죽는다.
 * 서버에서 필요한 건 op 을 읽고 좁히는 것뿐이라, 반상 재생(`../sequence/replay`)과 이 파일을 갈라 둔다.
 */

/** 스톤 색. 라이브러리의 StoneColor 와 같은 값이다 */
export type OpStone = 'BLACK' | 'WHITE';

export type PlayPayload = { y: number; x: number; stone: OpStone };
export type PassPayload = { stone: OpStone };

/**
 * `board_ops` 한 행. seq 는 1 부터 시작하고 `rooms.view_index` 와 같은 축을 쓴다
 * (view_index = n → n 번째 수까지 보고 있는 상태).
 */
export type BoardOp =
  | { seq: number; actorId: string; kind: 'play'; payload: PlayPayload }
  | { seq: number; actorId: string; kind: 'pass'; payload: PassPayload };

/** `board_ops` · `variation_ops` 를 읽을 때의 select 컬럼. `BoardOpRow` 의 키와 일치해야 한다 */
export const BOARD_OP_COLUMNS = 'seq, actor_id, kind, payload';

/** DB 행 · broadcast 페이로드에서 op 을 이루는 부분. payload 는 아직 검사하지 않은 jsonb 다 */
export type BoardOpRow = { seq: number; actor_id: string; kind: string; payload: unknown };

const isStone = (value: unknown): value is OpStone => value === 'BLACK' || value === 'WHITE';

/**
 * 알 수 없는 형태의 jsonb 를 BoardOp 으로 좁힌다.
 * DB 는 payload 를 검사하지 않으므로 여기가 유일한 관문이다.
 */
export function parseBoardOp(row: BoardOpRow): BoardOp | null {
  const { payload } = row;

  if (typeof payload !== 'object' || payload === null) return null;

  const base = { seq: row.seq, actorId: row.actor_id };
  const record = payload as Record<string, unknown>;

  if (!isStone(record.stone)) return null;

  if (row.kind === 'pass') return { ...base, kind: 'pass', payload: { stone: record.stone } };

  if (row.kind === 'play') {
    if (typeof record.y !== 'number' || typeof record.x !== 'number') return null;

    return { ...base, kind: 'play', payload: { y: record.y, x: record.x, stone: record.stone } };
  }

  return null;
}

/** 조회 결과를 op 목록으로 좁힌다. 형식이 틀린 행은 버리고, 결과가 없으면 빈 목록이다 */
export function parseBoardOps(rows: readonly BoardOpRow[] | null | undefined): BoardOp[] {
  return rows?.map(parseBoardOp).filter((op): op is BoardOp => op !== null) ?? [];
}

/**
 * broadcast 로 받은 op 을 어떻게 처리할지.
 *
 * Broadcast 는 at-most-once 라 유실될 수 있고, 중간 착수 절단이 일어나면 seq 가
 * **줄어들기도** 한다. "증가 불일치"가 아니라 "기대 seq 불일치"로 판정해야 두 경우를 모두 잡는다.
 *
 * - `apply`    : 내 마지막 수 바로 다음. 그대로 이어붙인다
 * - `truncate` : 절단을 동반한 착수. seq 이후를 버리고 이어붙이면 로컬에서 그대로 재현된다
 * - `resync`   : 사이가 비었다. 로컬 수순을 믿을 수 없으니 DB 에서 다시 읽는다
 * - `duplicate`: 이미 반영한 수. 무시한다
 */
export type OpArrival = 'apply' | 'truncate' | 'resync' | 'duplicate';

export function classifyArrival(seq: number, truncated: number, lastSeq: number): OpArrival {
  if (seq === lastSeq + 1) return 'apply';

  // 절단은 seq 를 뒤로 되돌린다. 되돌아갈 지점이 내가 아는 범위 안이면 로컬에서 재현 가능하다.
  if (truncated > 0 && seq <= lastSeq) return 'truncate';

  if (seq > lastSeq + 1) return 'resync';

  return 'duplicate';
}
