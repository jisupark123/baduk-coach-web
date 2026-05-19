# Board Layers

```ts
import {
  // Core layers (싱글톤)
  gridLayer,
  stoneLayer,
  starPointLayer,
  currentMoveLayer,
  sequenceHistoryLayer,
  overlayLayer,

  // Extension layers (인스턴스 생성)
  AtariWarningLayer,
  TerritoryGradationLayer,

  // 커스텀 레이어 구현용
  BoardRenderLayerBase,
} from '@dodagames/go'
```

`CanvasBoard`의 시각적 요소는 레이어 스택으로 구성된다.
각 레이어는 `BoardRenderLayer` 인터페이스를 구현하며, `customLayers` prop으로 추가·교체할 수 있다.

---

## `BoardRenderLayer` 인터페이스

```ts
interface BoardRenderLayer {
  render(context: RenderContext): void       // 필수. 실제 그리기 담당

  init?(ctx, boardStyleConfig, stoneStyleConfig): Promise<void>  // 리소스 초기화
  onAttach?(options: { requestRender: () => void }): void        // 파이프라인 연결 시
  onDetach?(): void                                               // 파이프라인 분리 시
  isAnimated?: boolean  // true면 requestAnimationFrame 루프 활성화
}
```

`render`가 받는 `RenderContext`:

```ts
interface RenderContext {
  ctx: DrawingContext        // 드로잉 API
  board: Board
  boardSize: number
  boardStyleConfig: BoardStyleConfig
  stoneStyleConfig: StoneStyleConfig
  metrics: BoardMetrics      // 좌표 변환, cellGap, endMargin 등
  currentMove?: Move
  showCurrentMoveMarker?: boolean
  sequenceHistory?: SequenceHistory
  showStarPoints?: boolean
  overlay?: BoardOverlay
}
```

---

## Core Layers (내장, 싱글톤)

`CanvasBoard`가 기본으로 포함하는 레이어들. `customLayers`에 별도로 추가할 필요 없다.

| export | 역할 |
|--------|------|
| `gridLayer` | 격자선 |
| `starPointLayer` | 화점 |
| `stoneLayer` | 돌 |
| `currentMoveLayer` | 마지막 수 마커 |
| `sequenceHistoryLayer` | 수순 번호 |
| `overlayLayer` | `BoardOverlay` 렌더링 |

---

## Extension Layers

### `AtariWarningLayer`

단수(아타리) 상태인 돌 위에 빨간 원을 fade-in/out 애니메이션으로 표시한다.

```ts
customLayers={[new AtariWarningLayer()]}
```

- `isAnimated = true` — 자동으로 rAF 루프가 활성화됨
- `currentMove`가 바뀔 때마다 애니메이션 리셋

### `TerritoryGradationLayer`

포텐셜 필드 알고리즘으로 흑/백 영향권을 그라데이션으로 시각화한다. Canvas 전용.

```ts
new TerritoryGradationLayer({
  colors?: {
    black?: [r, g, b],  // 기본값: [20, 50, 255]
    white?: [r, g, b],  // 기본값: [140, 140, 140]
  },
  config?: Partial<TerritoryGradationLayerConfig>,
})
```

```ts
interface TerritoryGradationLayerConfig {
  resolution: number          // 계산 해상도 (기본값: 100)
  decayOffset: number         // 영향력 감쇠 날카로움 (기본값: 0.5)
  intensityScale: number      // 가시성 배율 (기본값: 2000)
  neutralThreshold: number    // 중립 영역 민감도 (기본값: 0.001)
  maxOpacity: number          // 최대 투명도 0~255 (기본값: 230)
  mixBlendMode: GlobalCompositeOperation  // 기본값: 'lighten'
  blurAmount: string          // CSS blur (기본값: '25px')
  layerOpacity: number        // 전체 레이어 불투명도 (기본값: 0.3)
}
```

---

## 커스텀 레이어 만들기

외부 상태를 받아야 하는 경우 `BoardRenderLayerBase`를 상속하면 `requestRender()`를 사용할 수 있다.

```ts
import { BoardRenderLayerBase, type RenderContext } from '@dodagames/go'

class MyLayer extends BoardRenderLayerBase {
  render(context: RenderContext): void {
    const { ctx, board, metrics } = context
    // ctx.drawXxx(...) 로 그리기
  }
}
```

단순히 `BoardRenderLayer`를 구현해도 된다.

```ts
import type { BoardRenderLayer, RenderContext } from '@dodagames/go'

const myLayer: BoardRenderLayer = {
  render(context: RenderContext) {
    // ...
  },
}
```

### `customLayers` 전달

```tsx
<CanvasBoard
  customLayers={[new AtariWarningLayer(), new MyLayer()]}
  ...
/>
```

레이어는 배열 순서대로 위에서 아래로 그려진다.

> 레이어 내부에서 그리기에 사용하는 `DrawingContext` API는 [drawing.md](./drawing.md) 참고.
