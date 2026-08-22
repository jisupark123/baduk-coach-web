import { describe, expect, it } from 'vitest';

import { parseSgfGame } from '@/features/rooms/upload/load-sgf';

/** 최소 골격의 SGF 를 만든다 */
const sgf = (size: number, body: string, root = '') => `(;FF[4]GM[1]SZ[size]${root}${body})`.replace('size', `${size}`);

describe('parseSgfGame', () => {
  it('수순을 board_ops 페이로드로 펼친다', () => {
    const result = parseSgfGame(sgf(19, ';B[pd];W[dp];B[pq]'), 19);

    expect(result).toEqual({
      ok: true,
      ops: [
        { kind: 'play', payload: { y: 3, x: 15, stone: 'BLACK' } },
        { kind: 'play', payload: { y: 15, x: 3, stone: 'WHITE' } },
        { kind: 'play', payload: { y: 16, x: 15, stone: 'BLACK' } },
      ],
      meta: expect.objectContaining({ total_moves: 3 }),
    });
  });

  it('패스를 pass op 으로 남긴다 — 반상은 그대로여도 차례는 넘어간다', () => {
    const result = parseSgfGame(sgf(19, ';B[pd];W[]'), 19);

    expect(result).toMatchObject({ ok: true, ops: [{ kind: 'play' }, { kind: 'pass', payload: { stone: 'WHITE' } }] });
  });

  // 포매터는 알아볼 수 없는 입력에 throw 하지 않고 빈 Game 을 돌려준다.
  // 명백히 잘못된 파일은 업로드 전 validateSgf 가 이미 걸러 낸다
  it('SGF 가 아니면 수순 없음으로 걸러진다', () => {
    expect(parseSgfGame('not an sgf at all', 19)).toEqual({ ok: false, error: 'empty' });
  });

  it('방과 판 크기가 다르면 거절한다 — 좌표가 통째로 어긋난다', () => {
    expect(parseSgfGame(sgf(9, ';B[cc]'), 19)).toEqual({ ok: false, error: 'board_size' });
  });

  it('초기 배치(AB/AW)가 있으면 거절한다 — 담을 op kind 가 아직 없다', () => {
    expect(parseSgfGame(sgf(19, ';B[cc]', 'AB[dd][pp]'), 19)).toEqual({ ok: false, error: 'setup_stones' });
  });

  it('수순이 없으면 거절한다', () => {
    expect(parseSgfGame(sgf(19, ''), 19)).toEqual({ ok: false, error: 'empty' });
  });
});
