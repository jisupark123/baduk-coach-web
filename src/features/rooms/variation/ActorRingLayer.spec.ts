import { Board, Coordinate, Move, Stone } from '@dodagames/go';
import { describe, expect, it, vi } from 'vitest';

import { ActorRingLayer } from '@/features/rooms/variation/ActorRingLayer';
import { coordKey } from '@/features/rooms/variation/replay';

/** `render` 가 실제로 쓰는 것만 흉내 낸 DrawingContext */
const fakeContext = () => ({
  save: vi.fn(),
  restore: vi.fn(),
  beginPath: vi.fn(),
  arc: vi.fn(),
  stroke: vi.fn(),
  strokeStyle: '',
  lineWidth: 0,
});

const fakeMetrics = {
  stoneSize: 40,
  stoneRadius: 20,
  toCanvasCoordinate: ({ y, x }: Coordinate) => ({ x: x * 40, y: y * 40 }),
};

// RenderContext 전체를 만들 필요는 없다. 레이어가 읽는 세 필드만 넘긴다
const renderWith = (layer: ActorRingLayer, board: Board, ctx: ReturnType<typeof fakeContext>) =>
  layer.render({ ctx, board, metrics: fakeMetrics } as never);

describe('ActorRingLayer', () => {
  it('돌이 있는 자리에만 링을 그린다', () => {
    const board = new Board(9).setMove(Move.at({ y: 3, x: 3 }, Stone.BLACK));
    const layer = new ActorRingLayer();
    const ctx = fakeContext();

    layer.setColors(new Map([[coordKey(3, 3), '#0ea5e9']]));
    renderWith(layer, board, ctx);

    expect(ctx.arc).toHaveBeenCalledTimes(1);
    expect(ctx.arc).toHaveBeenCalledWith(120, 120, 20 * 0.92, 0, Math.PI * 2);
  });

  it('따내진 자리는 건너뛴다 — 유령 링을 지우는 정리 로직이 필요 없다', () => {
    const board = new Board(9); // (3,3) 은 비어 있다
    const layer = new ActorRingLayer();
    const ctx = fakeContext();

    layer.setColors(new Map([[coordKey(3, 3), '#0ea5e9']]));
    renderWith(layer, board, ctx);

    expect(ctx.arc).not.toHaveBeenCalled();
  });

  it('색이 없으면 아무것도 그리지 않는다', () => {
    const layer = new ActorRingLayer();
    const ctx = fakeContext();

    renderWith(layer, new Board(9), ctx);

    expect(ctx.save).not.toHaveBeenCalled();
  });

  it('색이 바뀌면 다시 그리기를 요청한다', () => {
    const layer = new ActorRingLayer();
    const requestRender = vi.fn();

    layer.onAttach({ requestRender });
    layer.setColors(new Map([[coordKey(0, 0), '#fff']]));
    expect(requestRender).toHaveBeenCalledTimes(1);

    // 분리된 뒤에는 죽은 렌더러를 깨우지 않는다
    layer.onDetach();
    layer.setColors(new Map());
    expect(requestRender).toHaveBeenCalledTimes(1);
  });
});
