/**
 * 판 클릭 한 번의 의미를 결정한다 — M4 설계의 핵심 규칙.
 *
 * 같은 클릭이 모드와 착수 토글에 따라 "수순 넘기기"도 되고 "착수"도 되고
 * "뒤 수순을 잘라내고 착수"도 된다. 이 판정을 컴포넌트 안에 흩어 두면
 * 조합이 늘어날 때마다 어긋나므로 순수 함수 하나로 모아 둔다.
 */

export type BoardClickInput = {
  /** 역할 · 잠금 관문 (permissions.canPlay) */
  canPlay: boolean;
  /** rooms.edit_mode — 방장이 켠 착수 토글 */
  editMode: boolean;
  /** 클릭한 지점에 이미 돌이 있는가 */
  occupied: boolean;
  /** rooms.view_index — 방 전원이 공유하는 재생 위치 */
  viewIndex: number;
  /** 메인 수순의 전체 수 */
  totalMoves: number;
};

export type BoardClickAction =
  /** 아무 일도 하지 않는다 */
  | 'none'
  /** 다음 수순으로 진행 (view_index + 1) */
  | 'redo'
  /** 메인 수순 끝에 착수 */
  | 'play'
  /** view_index 뒤의 수순을 잘라내고 착수 — 확인을 받아야 한다 */
  | 'play-truncate';

export function boardClickAction({
  canPlay,
  editMode,
  occupied,
  viewIndex,
  totalMoves,
}: BoardClickInput): BoardClickAction {
  // 관람자거나 방장이 잠갔다면 판은 읽기 전용이다
  if (!canPlay) return 'none';

  // 토글 OFF — 클릭은 순수 탐색 조작. 마지막 수에서는 넘길 곳이 없다
  if (!editMode) return viewIndex < totalMoves ? 'redo' : 'none';

  // 토글 ON — 빈 점에만 둘 수 있다
  if (occupied) return 'none';

  return viewIndex < totalMoves ? 'play-truncate' : 'play';
}

/** 우클릭(onAltSelect) — 되감기. 토글 상태와 무관하게 항상 같다 */
export function boardAltClickAction({
  canPlay,
  viewIndex,
}: Pick<BoardClickInput, 'canPlay' | 'viewIndex'>): 'undo' | 'none' {
  if (!canPlay) return 'none';

  return viewIndex > 0 ? 'undo' : 'none';
}
