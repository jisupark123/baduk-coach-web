import { Board, Coordinate, Move, SequenceHistory, Stone } from '@dodagames/go';
import { describe, expect, it, vi } from 'vitest';

import {
  latestNumberFontSize,
  latestNumberOffset,
  SequenceNumberLayer,
  sequenceNumberFontSize,
} from '@/features/rooms/board/SequenceNumberLayer';
import { COOL_GRAY_STONE_STYLE } from '@/features/rooms/board/stoneStyle';

/** `render` 가 실제로 쓰는 것만 흉내 낸 DrawingContext. fillText 시점의 글꼴 · 색을 함께 남긴다 */
const fakeContext = () => {
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    font: '',
    fillStyle: '',
    textAlign: '',
    textBaseline: '',
    drawn: [] as { label: string; x: number; y: number; font: string; color: string }[],
    fillText(label: string, x: number, y: number) {
      ctx.drawn.push({ label, x, y, font: ctx.font, color: ctx.fillStyle });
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
  it('수순 첫 수부터 1, 2 … 를 돌 색에 맞는 색으로 그린다', () => {
    const { board, sequence } = play([Move.at({ y: 3, x: 3 }, Stone.BLACK), Move.at({ y: 3, x: 4 }, Stone.WHITE)]);
    const layer = new SequenceNumberLayer();
    const ctx = fakeContext();

    layer.setSequence(sequence);
    renderWith(layer, board, ctx);

    expect(ctx.drawn.map(({ label, color }) => [label, color])).toEqual([
      ['2', COOL_GRAY_STONE_STYLE.WHITE.sequenceNumberColor],
      ['1', COOL_GRAY_STONE_STYLE.BLACK.sequenceNumberColor],
    ]);
  });

  it('최근 수는 표식과 겹치지 않게 좌상단에 작게, 나머지 수는 돌 가운데에 그린다', () => {
    const { board, sequence } = play([Move.at({ y: 3, x: 3 }, Stone.BLACK), Move.at({ y: 3, x: 4 }, Stone.WHITE)]);
    const layer = new SequenceNumberLayer();
    const ctx = fakeContext();

    layer.setSequence(sequence);
    renderWith(layer, board, ctx);

    const [latest, earlier] = ctx.drawn;
    const offset = latestNumberOffset(40);

    expect(offset).toBeGreaterThan(0);
    expect(latest).toMatchObject({
      label: '2',
      x: 160 - offset,
      y: 120 - offset + latestNumberFontSize('2', 40) * 0.05,
    });
    expect(latest?.font).toContain(`${latestNumberFontSize('2', 40)}px`);
    expect(earlier).toMatchObject({ label: '1', x: 120, y: 120 + sequenceNumberFontSize('1', 40) * 0.05 });
    expect(earlier?.font).toContain(`${sequenceNumberFontSize('1', 40)}px`);
    expect(latestNumberFontSize('2', 40)).toBeLessThan(sequenceNumberFontSize('2', 40));
  });

  it('마지막 수가 패스면 표식이 없으므로 모든 번호를 가운데에 그린다', () => {
    const black = Move.at({ y: 3, x: 3 }, Stone.BLACK);
    const board = new Board(19).setMove(black);
    const sequence = SequenceHistory.of([new Board(19), board, board], [black, Move.pass(Stone.WHITE)]);
    const layer = new SequenceNumberLayer();
    const ctx = fakeContext();

    layer.setSequence(sequence);
    renderWith(layer, board, ctx);

    expect(ctx.drawn).toEqual([expect.objectContaining({ label: '1', x: 120 })]);
  });

  it('가운데 번호는 두 자리부터, 최근 수 번호는 세 자리부터 작게 그린다', () => {
    expect(sequenceNumberFontSize('12', 40)).toBeLessThan(sequenceNumberFontSize('9', 40));
    expect(latestNumberFontSize('12', 40)).toBe(latestNumberFontSize('9', 40));
    expect(latestNumberFontSize('100', 40)).toBeLessThan(latestNumberFontSize('99', 40));

    const moves = Array.from({ length: 11 }, (_, i) => Move.at({ y: 0, x: i }, i % 2 ? Stone.WHITE : Stone.BLACK));
    const { board, sequence } = play(moves);
    const layer = new SequenceNumberLayer();
    const ctx = fakeContext();

    layer.setSequence(sequence);
    renderWith(layer, board, ctx);

    const ten = ctx.drawn.find(({ label }) => label === '10');

    expect(ten?.font).toContain(`${sequenceNumberFontSize('10', 40)}px`);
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

    expect(ctx.drawn.map(({ label }) => label)).toEqual(['3']);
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
