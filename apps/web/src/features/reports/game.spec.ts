import { Stone } from '@dodagames/go';
import { describe, expect, it } from 'vitest';

import { cleanSgf, nextVariationMove, parseReportGame, playVariation } from '@/features/reports/game';

const SGF = '(;FF[4]SZ[9]PB[홍길동]C[비공개 메모];B[cc];W[gg];B[cg]C[수 설명])';
const variation = (fromMove: number, moves: { y: number; x: number; stone: 'BLACK' | 'WHITE' }[] = []) => ({
  id: 'v',
  fromMove,
  moves,
  comment: '',
});

describe('cleanSgf', () => {
  it('수순은 남기고 이름과 주석은 뺀다', () => {
    const cleaned = cleanSgf(SGF)!;

    expect(parseReportGame(cleaned)!.moves).toHaveLength(3);
    expect(cleaned).not.toContain('홍길동');
    expect(cleaned).not.toContain('메모');
    expect(cleaned).not.toContain('설명');
  });

  it('치석이 있는 기보도 초기 배치를 지킨다', () => {
    const game = parseReportGame(cleanSgf('(;SZ[9]AB[cc][gg];W[cg])')!)!;

    expect(game.initialBoard.get({ y: 2, x: 2 })).toBe(Stone.BLACK);
    expect(game.moves[0]!.stone).toBe(Stone.WHITE);
  });

  it('읽지 못하거나 수가 없으면 null', () => {
    expect(cleanSgf('바둑')).toBeNull();
    expect(cleanSgf('(;SZ[9])')).toBeNull();
  });
});

describe('playVariation', () => {
  const history = parseReportGame(SGF)!;

  it('원본의 그 수를 둘 차례에서 시작한다', () => {
    expect(playVariation(history, variation(1)).turn).toBe(Stone.WHITE);
    expect(playVariation(history, variation(2)).turn).toBe(Stone.BLACK);
    // 마지막 수(흑) 뒤는 백 차례
    expect(playVariation(history, variation(3)).turn).toBe(Stone.WHITE);
  });

  it('참고도의 수만 수순에 담고 원본 돌은 판에 남긴다', () => {
    const line = playVariation(history, variation(1, [{ y: 4, x: 4, stone: 'WHITE' }]));

    expect(line.sequence.moves).toHaveLength(1);
    expect(line.board.get({ y: 4, x: 4 })).toBe(Stone.WHITE);
    expect(line.board.get({ y: 2, x: 2 })).toBe(Stone.BLACK);
    expect(line.board.get({ y: 6, x: 6 })).toBe(Stone.EMPTY);
    expect(line.turn).toBe(Stone.BLACK);
  });

  it('둘 수 없는 자리는 더하지 않고, 저장돼 있으면 그 앞에서 멈춘다', () => {
    const line = playVariation(history, variation(1, [{ y: 2, x: 2, stone: 'WHITE' }]));

    expect(line.sequence.moves).toHaveLength(0);
    expect(nextVariationMove(line, { y: 2, x: 2 })).toBeNull();
    expect(nextVariationMove(line, { y: 0, x: 0 })).toEqual({ y: 0, x: 0, stone: 'WHITE' });
  });
});
