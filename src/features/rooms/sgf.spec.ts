import { describe, expect, it } from 'vitest';

import { validateSgf } from '@/features/rooms/sgf';

const VALID_SGF = '(;GM[1]FF[4]SZ[19]PB[이세돌]PW[AlphaGo];B[pd];W[dp];B[cd])';

describe('validateSgf', () => {
  it('정상 SGF 를 통과시킨다', () => {
    expect(validateSgf('game.sgf', VALID_SGF)).toBeNull();
  });

  it('앞뒤 공백을 무시한다', () => {
    expect(validateSgf('game.sgf', `\n  ${VALID_SGF}  \n`)).toBeNull();
  });

  it('확장자를 대소문자 구분 없이 받는다', () => {
    expect(validateSgf('GAME.SGF', VALID_SGF)).toBeNull();
  });

  it('.sgf 가 아니면 거른다', () => {
    expect(validateSgf('game.txt', VALID_SGF)).toBe('extension');
  });

  it('빈 파일을 거른다', () => {
    expect(validateSgf('game.sgf', '   \n  ')).toBe('empty');
  });

  it('게임 트리로 감싸이지 않으면 거른다', () => {
    expect(validateSgf('game.sgf', ';B[pd];W[dp]')).toBe('malformed');
  });

  it('속성 노드가 하나도 없으면 거른다', () => {
    expect(validateSgf('game.sgf', '(그냥 텍스트)')).toBe('malformed');
  });

  it('1MB 를 넘으면 거른다', () => {
    const huge = `(;GM[1]C[${'가'.repeat(400_000)}])`; // 한글 1자 = 3바이트

    expect(validateSgf('game.sgf', huge)).toBe('too_large');
  });
});
