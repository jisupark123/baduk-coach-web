import { Stone, type BoardRenderLayer, type RenderContext } from '@dodagames/go';

/**
 * 착수자 색 테두리 두께 — 돌 지름 대비 비율.
 * 기본 테두리보다 두꺼워야 기본 테두리를 빈틈없이 덮는다 (작은 판에서 색이 또렷한 효과도 있다)
 */
export const ACTOR_BORDER_WIDTH_RATIO = 0.08;

/**
 * 변화도 돌의 기본 테두리를 착수자 색 테두리로 바꿔 그리는 커스텀 레이어.
 *
 * `StoneStyleConfig` 는 `{ BLACK, WHITE }` 전역 프로필이라 돌마다 다른 색을 줄 수 없다.
 * 커스텀 레이어는 빌트인 레이어(돌 · 수순 번호) **다음에** 그려지므로 돌 위에 덧그릴 수 있다.
 * 테두리 띠를 돌 바깥 가장자리에 붙여 기본 테두리보다 두껍게 그리면, 기본 테두리가 띠 안에 가려져
 * 테두리 색만 바뀐 것처럼 보인다. 띠는 가장자리에만 있어 중앙의 수순 번호를 덮지 않는다.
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

    const lineWidth = metrics.stoneSize * ACTOR_BORDER_WIDTH_RATIO;
    // stroke 는 경로 중심 기준으로 안팎에 반씩 그려진다 — 바깥 가장자리를 돌 외곽(stoneSize / 2)에 맞춘다
    const radius = metrics.stoneSize / 2 - lineWidth / 2;

    ctx.lineWidth = lineWidth;

    for (const [key, color] of this.colors) {
      const [y, x] = key.split(',').map(Number);

      if (y === undefined || x === undefined) continue;

      // 따내진 자리는 그냥 건너뛴다 — 유령 링을 지우는 별도 정리 로직이 필요 없다
      if (board.get({ y, x }) === Stone.EMPTY) continue;

      const { x: cx, y: cy } = metrics.toCanvasCoordinate({ y, x });

      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }
}
