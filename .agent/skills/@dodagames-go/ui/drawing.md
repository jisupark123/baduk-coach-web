# DrawingContext

```ts
import type { DrawingContext, DrawingImage, DrawingGradientBounds, DrawingTextMetrics } from '@dodagames/go'
import { CanvasDrawingContext } from '@dodagames/go'
```

레이어의 `render(context)` 안에서 실제 그리기를 수행하는 플랫폼 중립 인터페이스.
`RenderContext.ctx`로 접근한다. → [layers.md](./layers.md) 참고

---

## `DrawingContext` 인터페이스

```ts
interface DrawingContext {
  // 스타일
  fillStyle: string
  strokeStyle: string
  lineWidth: number
  font: string
  textAlign: DrawingTextAlign       // 'left' | 'right' | 'center' | 'start' | 'end'
  textBaseline: DrawingTextBaseline // 'top' | 'middle' | 'bottom' | ...
  globalAlpha: number

  // 패스
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void
  closePath(): void
  stroke(): void
  fill(): void

  // 드로잉
  fillText(text: string, x: number, y: number): void
  clearRect(x: number, y: number, width: number, height: number): void
  measureText(text: string): DrawingTextMetrics

  // 상태 관리
  save(): void
  restore(): void
  translate(x: number, y: number): void

  // 이미지
  loadImage(url: string): Promise<DrawingImage>
  drawImage(image: DrawingImage, x: number, y: number, width: number, height: number): void

  // CSS gradient 문자열을 플랫폼 네이티브 그라디언트로 변환 후 fillStyle에 적용
  applyGradientFill(css: string, bounds: DrawingGradientBounds): void
}
```

`DrawingImage`는 불투명 타입이다. 직접 생성하지 말고 `ctx.loadImage(url)`의 반환값만 사용한다.

---

## `CanvasDrawingContext`

`DrawingContext`의 Web Canvas 2D 구현체. `CanvasRenderingContext2D`를 래핑한다.

Canvas 전용 API(`filter`, `globalCompositeOperation` 등)가 필요할 때 `rawCtx`로 원시 컨텍스트에 접근한다.

```ts
render(context: RenderContext) {
  if (!(context.ctx instanceof CanvasDrawingContext)) return  // Canvas 환경 아닐 때 스킵
  const rawCtx = context.ctx.rawCtx  // CanvasRenderingContext2D
  rawCtx.filter = 'blur(4px)'
  rawCtx.globalCompositeOperation = 'lighten'
}
```

---

## 커스텀 레이어에서 사용 예시

```ts
render(context: RenderContext) {
  const { ctx, metrics } = context

  ctx.save()
  ctx.fillStyle = 'rgba(255, 0, 0, 0.5)'
  ctx.beginPath()
  ctx.arc(
    metrics.endMargin + 3 * (metrics.cellGap + metrics.lineWidth),
    metrics.endMargin + 3 * (metrics.cellGap + metrics.lineWidth),
    metrics.cellGap * 0.4,
    0,
    Math.PI * 2,
  )
  ctx.fill()
  ctx.restore()
}
```
