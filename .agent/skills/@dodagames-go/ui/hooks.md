# UI Hooks

```ts
import {
  useBoardRenderer,
  useBoardInteraction,
  useInternalPreview,
  useElementSize,
} from '@dodagames/go'
```

`CanvasBoard` 내부를 구성하는 훅들. 커스텀 렌더러나 인터랙션 로직이 필요할 때 직접 조합해서 사용한다.
**대부분의 경우 `CanvasBoard` 컴포넌트를 직접 사용하면 충분하다.**

---

## `useBoardRenderer`

렌더러의 초기화·크기 변경·레이어 등록·렌더링을 통합 관리하는 훅.

```ts
import { useBoardRenderer, CanvasBoardRenderer } from '@dodagames/go'

const { renderFrame, hasAnimatedLayers } = useBoardRenderer(
  canvas,           // HTMLCanvasElement | null
  renderer,         // BoardRenderer 구현체 (예: CanvasBoardRenderer)
  {
    board,
    currentMove,
    showCurrentMoveMarker,
    sequenceHistory,
    boardSize,
    boardStyleConfig,
    stoneStyleConfig,
    showStarPoints,
    overlay,
    customLayers,
  }
)
```

- `renderFrame` — `isAnimated` 레이어가 있을 때만 `() => void` 반환, 없으면 `null`
- `hasAnimatedLayers` — 애니메이션 루프 활성화 여부

커스텀 구현 예시:

```tsx
const rendererRef = useRef(new CanvasBoardRenderer())
const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)

const { renderFrame } = useBoardRenderer(canvas, rendererRef.current, props)

useEffect(() => {
  if (!renderFrame) return
  let id: number
  const loop = () => { renderFrame(); id = requestAnimationFrame(loop) }
  id = requestAnimationFrame(loop)
  return () => cancelAnimationFrame(id)
}, [renderFrame])

return <canvas ref={setCanvas} />
```

---

## `useBoardInteraction`

마우스 이벤트(클릭·우클릭·호버)를 바둑판 좌표로 변환해 핸들러로 전달하는 훅.

```ts
const { onClick, onContextMenu, onMouseMove, onMouseLeave } = useBoardInteraction(
  boardSize: number,
  dimension: number,
  disabled: boolean,
  {
    onSelect: (coord: Coordinate) => void,
    onAltSelect?: (coord: Coordinate) => void,
    onHover?: (coord: Coordinate | null) => void,
  }
)
```

반환된 핸들러를 `<canvas>` 요소에 직접 바인딩한다.

```tsx
<canvas
  onClick={onClick}
  onContextMenu={onContextMenu}
  onMouseMove={onMouseMove}
  onMouseLeave={onMouseLeave}
/>
```

---

## `useInternalPreview`

마우스 호버 좌표를 받아 착수 미리보기(hover preview) 렌더링을 제어하는 훅.
`hoverPreview` prop을 처리하는 `CanvasBoard` 내부 로직.

```ts
const { onHover, currentHoverMoveRef } = useInternalPreview({
  board,
  hoverPreview: StoneColor | null,   // null이면 훅 비활성화
  renderPreview: (move: Move) => void,
  clearPreview: () => void,
})
```

- `onHover` — `useBoardInteraction`의 `onHover`에 전달할 핸들러 (`hoverPreview`가 null이면 `undefined`)
- `currentHoverMoveRef` — 현재 미리보기 Move. 애니메이션 루프에서 `renderBoard` 후 재적용 시 사용

---

## `useElementSize`

DOM 요소의 크기 변화를 감지하는 훅 (`ResizeObserver` 기반).

```ts
const { ref, width, height } = useElementSize<HTMLDivElement>()

return <div ref={ref}>...</div>
// width, height는 요소 크기에 따라 자동 갱신
```

`CanvasBoard`가 반응형 크기를 구현하기 위해 내부적으로 사용한다.
