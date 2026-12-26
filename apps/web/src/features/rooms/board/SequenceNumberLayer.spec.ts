import { Board, Coordinate, Move, SequenceHistory, Stone } from '@dodagames/go';
import { describe, expect, it, vi } from 'vitest';

import { SequenceNumberLayer } from '@/features/rooms/board/SequenceNumberLayer';
import { COOL_GRAY_STONE_STYLE } from '@/features/rooms/board/stoneStyle';

/** `render` 가 실제로 쓰는 것만 흉내 낸 DrawingContext. fillText 로 그린 번호를 남긴다 */
const fakeContext = () => {
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    font: '',
    fillStyle: '',
    textAlign: '',
    textBaseline: '',
    drawn: [] as string[],
    fillText(label: string) {
      ctx.drawn.push(label);
    },
  };

  return ctx;
};

const fakeMetrics = {
  stoneSize: 40,
  toCanvasCoordinate: ({ y, x }: Coordinate) => ({ x: x * 40, y: y * 40 }),
};

// RenderContext 전체를 만들 필요는 없다. 레이어가 읽는 필드만 넘긴다
const renderWith = (layer: SequenceNumberLayer, board: Board, ctx: ReturnType<typeof fakeContext>) =>
  layer.render({ ctx, board, metrics: fakeMetrics, stoneStyleConfig: COOL_GRAY_STONE_STYLE } as never);

/** 수를 차례로 놓아 판과 수순을 함께 만든다 */
const play = (moves: Move[]) =>
  moves.reduce(
    ({ board, sequence }, move) => {
      const next = board.setMove(move);

      return { board: next, sequence: sequence.record(next, move) };
    },
    { board: new Board(19), sequence: SequenceHistory.fromInitialBoard(new Board(19)) },
  );

describe('SequenceNumberLayer', () => {
  it('수순 첫 수부터 1, 2 … 를 그린다', () => {
    const { board, sequence } = play([Move.at({ y: 3, x: 3 }, Stone.BLACK), Move.at({ y: 3, x: 4 }, Stone.WHITE)]);
    const layer = new SequenceNumberLayer();
    const ctx = fakeContext();

    layer.setSequence(sequence);
    renderWith(layer, board, ctx);

    expect(ctx.drawn.toSorted()).toEqual(['1', '2']);
  });

  it('같은 자리에 다시 둔 수는 마지막 번호만 그리고, 비어 있는 자리 · 패스는 건너뛴다', () => {
    const coord = { y: 5, x: 5 };
    const first = Move.at(coord, Stone.BLACK);
    const pass = Move.pass(Stone.WHITE);
    const again = Move.at(coord, Stone.BLACK);
    const captured = Move.at({ y: 9, x: 9 }, Stone.WHITE);
    // (9,9) 는 따내져 판에서 비어 있다고 가정한다
    const board = new Board(19).setMove(first);
    const empty = new Board(19);
    const sequence = SequenceHistory.of([empty, board, board, board, board], [first, pass, again, captured]);
    const layer = new SequenceNumberLayer();
    const ctx = fakeContext();

    layer.setSequence(sequence);
    renderWith(layer, board, ctx);

    expect(ctx.drawn).toEqual(['3']);
  });

  it('수순이 없으면 아무것도 그리지 않는다', () => {
    const layer = new SequenceNumberLayer();
    const ctx = fakeContext();

    renderWith(layer, new Board(19), ctx);
    layer.setSequence(null);
    renderWith(layer, new Board(19), ctx);

    expect(ctx.save).not.toHaveBeenCalled();
  });

  it('수순이 바뀌면 다시 그리기를 요청한다', () => {
    const layer = new SequenceNumberLayer();
    const requestRender = vi.fn();

    layer.onAttach({ requestRender });
    requestRender.mockClear(); // 글꼴 로드 뒤 다시 그리기 요청은 이 검사와 무관하다
    layer.setSequence(null);
    expect(requestRender).toHaveBeenCalledTimes(1);

    // 분리된 뒤에는 죽은 렌더러를 깨우지 않는다
    layer.onDetach();
    layer.setSequence(null);
    expect(requestRender).toHaveBeenCalledTimes(1);
  });
});
