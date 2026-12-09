export type BoardHintInput = {
  canPlay: boolean;
  editMode: boolean;
  branching: boolean;
  totalMoves: number;
  viewIndex: number;
  isOwner: boolean;
  locked: boolean;
  isOffline: boolean;
  /** 마우스처럼 hover 가 가능한 입력 장치인가 (터치 기기는 false) */
  canHover: boolean;
};

/**
 * 반상 아래에 띄울 한 줄 안내. 위에서부터 먼저 맞는 규칙이 이긴다. 안내할 게 없으면 null.
 */
export function pickBoardHint({
  canPlay,
  editMode,
  branching,
  totalMoves,
  viewIndex,
  isOwner,
  locked,
  isOffline,
  canHover,
}: BoardHintInput): string | null {
  // 오프라인은 연결 배너가 말한다
  if (isOffline) return null;

  if (!canPlay && locked) return '방장이 제어권을 잠갔습니다. 지금은 보기만 할 수 있습니다.';
  if (!canPlay) return null;

  // 참고도 중에는 안내하지 않는다. 아래 원본 기보용 안내(빈 판 · 넘기기)도 맞지 않으므로 여기서 끝낸다
  if (branching) return null;

  if (totalMoves === 0) {
    if (editMode) {
      return canHover
        ? '빈 판입니다. 판을 눌러 첫 수를 두거나 SGF 파일을 판 위에 끌어다 놓으세요.'
        : '빈 판입니다. 판을 눌러 첫 수를 두거나 SGF 기보를 불러오세요.';
    }

    return isOwner
      ? '기보가 없습니다. 보기 전용을 해제하거나 SGF 기보를 불러오세요.'
      : '기보가 없습니다. SGF 기보를 불러오거나 방장이 보기 전용을 해제하면 시작합니다.';
  }

  if (viewIndex === 0 && !editMode) {
    return canHover ? '판을 클릭하면 다음 수, 우클릭하면 이전 수로 이동합니다.' : '판을 누르면 다음 수로 이동합니다.';
  }

  return null;
}
