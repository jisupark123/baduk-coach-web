import { Coordinate, Stone, type BoardRenderLayer, type RenderContext } from '@dodagames/go';

/** 링 두께 — 돌 지름 대비 비율 */
const WIDTH_RATIO = 0.08;
/** 링 반지름 — 돌 반지름 대비 비율. 1 보다 작아야 수순 번호를 덮지 않는다 */
const RADIUS_RATIO = 0.92;

/**
 * 변화도 돌에 착수자 색 링을 덧그리는 커스텀 레이어.
 *
 * `StoneStyleConfig` 는 `{ BLACK, WHITE }` 전역 프로필이라 돌마다 다른 색을 줄 수 없다.
 * 커스텀 레이어는 빌트인 레이어(돌 · 수순 번호) **다음에** 그려지므로 돌 위에 덧그릴 수 있다.
 *
 * 변화도 모드에서만 붙인다.
 */
export class ActorRingLayer implements BoardRenderLayer {
  readonly playTrigger = 'auto';

  private colors: ReadonlyMap<string, string> = new Map();
  private requestRender: (() => void) | null = null;

  onAttach({ requestRender }: { requestRender: () => void }): void {
    this.requestRender = requestRender;
  }

  onDetach(): void {
    this.requestRender = null;
  }

  /** 분기 op 수신 · 폐기 시 호출. `'y,x'` → 참가자 색 */
  setColors(next: ReadonlyMap<string, string>): void {
    this.colors = next;
    this.requestRender?.();
  }

  render({ ctx, board, metrics }: RenderContext): void {
    if (this.colors.size === 0) return;

    ctx.save();
    ctx.lineWidth = metrics.stoneSize * WIDTH_RATIO;

    for (const [key, color] of this.colors) {
      const [y, x] = key.split(',').map(Number);

      if (y === undefined || x === undefined) continue;

      // 따내진 자리는 그냥 건너뛴다 — 유령 링을 지우는 별도 정리 로직이 필요 없다
      if (board.get(y, x) === Stone.EMPTY) continue;

      const { x: cx, y: cy } = metrics.toCanvasCoordinate(new Coordinate(y, x));

      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.arc(cx, cy, metrics.stoneRadius * RADIUS_RATIO, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
