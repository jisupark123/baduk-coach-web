import { describe, expect, it } from 'vitest';

import { pickBoardHint, type BoardHintInput } from '@/features/rooms/board/hint';

const base: BoardHintInput = {
  canPlay: true,
  editMode: false,
  branching: false,
  totalMoves: 10,
  viewIndex: 5,
  isOwner: false,
  locked: false,
  isOffline: false,
  canHover: true,
};

const hint = (patch: Partial<BoardHintInput>) => pickBoardHint({ ...base, ...patch });

describe('pickBoardHint', () => {
  it('오프라인이면 다른 조건과 무관하게 안내하지 않는다', () => {
    expect(hint({ isOffline: true, canPlay: false, locked: true })).toBeNull();
    expect(hint({ isOffline: true, totalMoves: 0 })).toBeNull();
  });

  it('잠겨서 못 두면 잠금 안내를 한다', () => {
    expect(hint({ canPlay: false, locked: true })).not.toBeNull();
  });

  it('잠금이 아닌데 못 두는 경우(viewer)에는 안내하지 않는다', () => {
    expect(hint({ canPlay: false, locked: false })).toBeNull();
  });

  it('참고도 중에는 안내하지 않는다 — 원본 기보용 안내(빈 판 · 넘기기)도 띄우지 않는다', () => {
    expect(hint({ branching: true })).toBeNull();
    expect(hint({ branching: true, totalMoves: 0, editMode: true })).toBeNull();
    expect(hint({ branching: true, viewIndex: 0, editMode: false })).toBeNull();
  });

  it('빈 판이면 보기 전용 여부와 무관하게 안내한다', () => {
    expect(hint({ totalMoves: 0, editMode: true })).not.toBeNull();
    expect(hint({ totalMoves: 0, editMode: false })).not.toBeNull();
  });

  it('첫 위치에서 보기 전용이면 안내한다', () => {
    expect(hint({ viewIndex: 0 })).not.toBeNull();
  });

  it('첫 위치라도 보기 전용이 아니면 안내하지 않는다', () => {
    expect(hint({ viewIndex: 0, editMode: true })).toBeNull();
  });

  it('진행 중인 기보에서는 안내하지 않는다', () => {
    expect(hint({})).toBeNull();
  });
});
