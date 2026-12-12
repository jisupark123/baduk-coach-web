import { describe, expect, it } from 'vitest';

import { boardAltClickAction, boardClickAction, type BoardClickInput } from '@/features/rooms/board/click';

const input = (overrides: Partial<BoardClickInput> = {}): BoardClickInput => ({
  canPlay: true,
  editMode: false,
  occupied: false,
  viewIndex: 0,
  totalMoves: 10,
  ...overrides,
});

describe('boardClickAction', () => {
  it('조작 권한이 없으면 어떤 조합에서도 아무 일도 없다', () => {
    for (const editMode of [true, false]) {
      for (const occupied of [true, false]) {
        expect(boardClickAction(input({ canPlay: false, editMode, occupied }))).toBe('none');
      }
    }
  });

  describe('토글 OFF — 탐색 전용', () => {
    it('돌이 있든 없든 다음 수순으로 진행한다', () => {
      expect(boardClickAction(input({ viewIndex: 3 }))).toBe('redo');
      expect(boardClickAction(input({ viewIndex: 3, occupied: true }))).toBe('redo');
    });

    it('마지막 수에서는 넘길 곳이 없다', () => {
      expect(boardClickAction(input({ viewIndex: 10, totalMoves: 10 }))).toBe('none');
    });
  });

  describe('토글 ON — 착수', () => {
    it('마지막 수 위치의 빈 점은 그냥 이어 둔다', () => {
      expect(boardClickAction(input({ editMode: true, viewIndex: 10, totalMoves: 10 }))).toBe('play');
    });

    it('빈 판 방의 첫 수도 그냥 둔다', () => {
      expect(boardClickAction(input({ editMode: true, viewIndex: 0, totalMoves: 0 }))).toBe('play');
    });

    it('중간 위치의 빈 점은 뒤 수순을 자르고 둔다', () => {
      expect(boardClickAction(input({ editMode: true, viewIndex: 4, totalMoves: 10 }))).toBe('play-truncate');
    });

    it('돌이 이미 있는 점은 무시한다', () => {
      expect(boardClickAction(input({ editMode: true, occupied: true, viewIndex: 4 }))).toBe('none');
      expect(boardClickAction(input({ editMode: true, occupied: true, viewIndex: 10, totalMoves: 10 }))).toBe('none');
    });
  });
});

describe('boardAltClickAction', () => {
  it('되감는다', () => {
    expect(boardAltClickAction({ canPlay: true, viewIndex: 5 })).toBe('undo');
  });

  it('처음 위치에서는 무시한다', () => {
    expect(boardAltClickAction({ canPlay: true, viewIndex: 0 })).toBe('none');
  });

  it('조작 권한이 없으면 무시한다', () => {
    expect(boardAltClickAction({ canPlay: false, viewIndex: 5 })).toBe('none');
  });
});
