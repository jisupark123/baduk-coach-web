import { Board, standardRuleGameSgfFormatter } from '@dodagames/go';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import type { BoardOp } from '@/features/rooms/board/op-types';
import { SequenceLine } from '@/features/rooms/sequence/line';
import { parseSgfGame } from '@/features/rooms/upload/load-sgf';

const fixturesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__');

const readFixture = (name: string) => readFileSync(path.join(fixturesDir, name), 'utf-8');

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

describe('픽스처 라운드트립', () => {
  const cases: { file: string; size: number; totalMoves: number }[] = [
    { file: 'game-19x19.sgf', size: 19, totalMoves: 63 },
    { file: 'game-9x9.sgf', size: 9, totalMoves: 16 },
  ];

  it.each(cases)('$file — 파싱한 ops 를 replay 하면 원본 기보와 반상이 일치한다', ({ file, size, totalMoves }) => {
    const content = readFixture(file);
    const result = parseSgfGame(content, size);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.ops).toHaveLength(totalMoves);

    const ops: BoardOp[] = result.ops.map((op, i) => ({ ...op, seq: i + 1, actorId: 'sgf' }));
    const line = SequenceLine.main(new Board(size), ops);
    const { history, rejected } = line;

    expect(rejected).toEqual([]);
    expect(history.moves).toHaveLength(ops.length);

    const original = standardRuleGameSgfFormatter.parse(content);

    expect(history.lastBoard.equals(original.currentBoard)).toBe(true);
  });

  it('variations.sgf — 분기는 무시하고 메인 라인(첫 자식)만 읽는다', () => {
    const content = readFixture('variations.sgf');
    const result = parseSgfGame(content, 19);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // 공통 6수 + 첫 번째 분기(메인 라인) 2수 = 8수. 두 번째 분기는 포함되지 않는다
    expect(result.ops).toHaveLength(8);

    const ops: BoardOp[] = result.ops.map((op, i) => ({ ...op, seq: i + 1, actorId: 'sgf' }));
    const line = SequenceLine.main(new Board(19), ops);
    const { history, rejected } = line;

    expect(rejected).toEqual([]);

    const original = standardRuleGameSgfFormatter.parse(content);

    expect(history.lastBoard.equals(original.currentBoard)).toBe(true);
  });

  it('handicap.sgf — 치석(AB) 이 있으면 setup_stones 로 거절한다', () => {
    const content = readFixture('handicap.sgf');

    expect(parseSgfGame(content, 19)).toEqual({ ok: false, error: 'setup_stones' });
  });

  it('game-19x19.sgf — 대국자·덤·결과·날짜·수순 수 메타를 읽는다', () => {
    const content = readFixture('game-19x19.sgf');
    const result = parseSgfGame(content, 19);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.meta).toEqual(
      expect.objectContaining({
        player_black: '김국수',
        player_white: '이국수',
        komi: 6.5,
        result: 'B+3.5',
        date: '2026-09-17',
        total_moves: 63,
      }),
    );
  });

  it('루트 속성 값의 이스케이프(\\] · \\\\)를 풀고, 다른 속성 이름 끝에 붙은 식별자는 무시한다', () => {
    const result = parseSgfGame(sgf(19, ';B[pd];W[dp]', 'APB[x]PB[a\\]b]PW[c\\\\d]'), 19);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.meta).toEqual(expect.objectContaining({ player_black: 'a]b', player_white: 'c\\d' }));
  });
});
