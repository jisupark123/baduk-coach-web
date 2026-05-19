# CanvasBoard

```ts
import { CanvasBoard } from '@dodagames/go'
```

바둑판을 화면에 렌더링하는 React 컴포넌트. Canvas 기반이며 반응형(부모 너비 기준 정사각형)으로 동작한다.

---

## Props (`BoardProps` + Web 전용)

```ts
// 필수
board: Board                        // 현재 보드 상태
boardStyleConfig: BoardStyleConfig  // 판 스타일 → styling.md 참고
stoneStyleConfig: StoneStyleConfig  // 돌 스타일 → styling.md 참고
onSelect: (coord: Coordinate) => void  // 좌클릭 핸들러

// 선택
currentMove?: Move                  // 마지막 착수 (마커 표시용)
showCurrentMoveMarker?: boolean     // 마지막 수 마커 표시 여부 (기본값: undefined)
sequenceHistory?: SequenceHistory   // 수순 번호 표시용
showStarPoints?: boolean            // 화점 표시 여부 (기본값: true)
overlay?: BoardOverlay              // 오버레이 (이모지, 아이콘 등)
customLayers?: BoardRenderLayer[]   // 사용자 정의 레이어 → layers.md 참고
disabled?: boolean                  // 클릭 비활성화 (기본값: false)
onAltSelect?: (coord: Coordinate) => void  // 우클릭 핸들러

// Web 전용
hoverPreview?: StoneColor | null    // 마우스 호버 시 미리보기 색 (null이면 비활성)
```

---

## 기본 사용 예시

```tsx
import {
  CanvasBoard,
  woodBoardStyleConfig,
  classicStoneStyleConfig,
} from '@dodagames/go'

function GameView({ game, onMove }) {
  return (
    <CanvasBoard
      board={game.currentBoard}
      currentMove={game.lastMove ?? undefined}
      showCurrentMoveMarker
      boardStyleConfig={woodBoardStyleConfig}
      stoneStyleConfig={classicStoneStyleConfig}
      onSelect={(coord) => onMove(coord)}
      hoverPreview={game.currentTurn}
    />
  )
}
```

---

## `BoardOverlay`

교차점에 이모지·텍스트·아이콘 등을 표시할 때 사용한다.

```ts
import { BoardOverlay } from '@dodagames/go'

// BoardOverlay는 overlay.ts에서 정의됨
// overlay prop으로 전달하면 OverlayLayer가 해당 위치에 렌더링
```

> `BoardOverlay` 구성 방법은 `core/overlay.md` 참고 (작성 예정).

---

## 반응형 동작

`CanvasBoard`는 항상 `width: 100%` + `aspect-ratio: 1/1`로 렌더링된다.
부모 컨테이너의 너비를 감지해 자동으로 canvas 크기를 조절하므로, 별도 크기 지정 없이 부모의 너비만 제어하면 된다.

```tsx
<div style={{ width: '400px' }}>
  <CanvasBoard ... />  {/* 400x400으로 렌더링 */}
</div>
```
