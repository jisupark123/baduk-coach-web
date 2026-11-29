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
    expect(hint({ canPlay: false, locked: true })).toBe(
      '방장이 제어권을 잠갔습니다. 지금은 함께 보기만 할 수 있습니다.',
    );
  });

  it('잠금이 아닌데 못 두는 경우(viewer)에는 안내하지 않는다', () => {
    expect(hint({ canPlay: false, locked: false })).toBeNull();
  });

  it('참고도 중에는 참고도 안내를 한다', () => {
    expect(hint({ branching: true })).toBe('판을 눌러 참고도를 두어 보세요. 끝내면 원본 수순으로 돌아갑니다.');
  });

  it('빈 판에서 착수 모드가 켜져 있으면 첫 수 안내를 하고 hover 가능 여부로 문구가 갈린다', () => {
    expect(hint({ totalMoves: 0, editMode: true, canHover: true })).toBe(
      '빈 판입니다. 판을 눌러 첫 수를 두거나 SGF 파일을 판 위에 끌어다 놓으세요.',
    );
    expect(hint({ totalMoves: 0, editMode: true, canHover: false })).toBe(
      '빈 판입니다. 판을 눌러 첫 수를 두거나 SGF 기보를 불러오세요.',
    );
  });

  it('빈 판에서 착수 모드가 꺼져 있으면 방장과 그 외의 문구가 다르다', () => {
    expect(hint({ totalMoves: 0, isOwner: true })).toBe('기보가 없습니다. 착수 모드를 켜거나 SGF 기보를 불러오세요.');
    expect(hint({ totalMoves: 0, isOwner: false })).toBe(
      '기보가 없습니다. SGF 기보를 불러오거나 방장이 착수 모드를 켜면 시작합니다.',
    );
  });

  it('첫 위치에서 착수 모드가 꺼져 있으면 이동 방법을 안내한다', () => {
    expect(hint({ viewIndex: 0, canHover: true })).toBe('판을 클릭하면 다음 수, 우클릭하면 이전 수로 이동합니다.');
    expect(hint({ viewIndex: 0, canHover: false })).toBe('판을 누르면 다음 수로 이동합니다.');
  });

  it('첫 위치라도 착수 모드가 켜져 있으면 안내하지 않는다', () => {
    expect(hint({ viewIndex: 0, editMode: true })).toBeNull();
  });

  it('진행 중인 기보에서는 안내하지 않는다', () => {
    expect(hint({})).toBeNull();
  });
});
