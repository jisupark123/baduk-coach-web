# History

```ts
import { SequenceHistory, BasicSequenceManager, SequenceManager } from '@dodagames/go';
```

수순(착수 기록)을 저장하고 탐색하는 모듈.

- **`SequenceHistory`** — 불변 수순 스냅샷. `Game`의 내부 상태로 사용.
- **`BasicSequenceManager`** — undo/redo가 필요한 편집 환경에서 사용하는 뮤터블 매니저.

---

## `SequenceHistory`

불변 값 객체. `boardHistory`의 길이는 항상 `moveHistory.length + 1`.

### 생성

```ts
SequenceHistory.fromInitialBoard(initialBoard: Board): SequenceHistory
SequenceHistory.fromHistory(boardHistory: Board[], moveHistory: Move[]): SequenceHistory
```

### 읽기

```ts
history.initialBoard: Board
history.lastBoard: Board
history.lastMove: Move | null
history.boardHistory: Board[]   // 복사본 반환
history.moveHistory: Move[]     // 복사본 반환
```

### 조작 (새 인스턴스 반환)

```ts
history.record(newBoard: Board, newMove: Move): SequenceHistory
// 끝에 새 board/move 추가

history.slice(start: number, end?: number): SequenceHistory
// boardHistory 인덱스 기준 슬라이스 (Array.prototype.slice와 동일한 시그니처)
// 예: history.slice(4) → 4수 이후 구간
```

---

## `BasicSequenceManager`

undo/redo 커서(`currentIndex`)를 내부에 가지는 뮤터블 매니저.
`SequenceManager` 인터페이스를 구현한다.

### 생성

```ts
new BasicSequenceManager(initialBoard: Board)
new BasicSequenceManager(history: SequenceHistory)
new BasicSequenceManager(history: SequenceHistory, currentIndex: number)
```

### 상태 읽기

```ts
manager.currentBoard: Board
manager.currentMove: Move | null          // 현재 인덱스 직전 착수
manager.initialBoard: Board
manager.fullSequenceHistory: SequenceHistory     // 전체 기록 (undo된 것 포함)
manager.currentSequenceHistory: SequenceHistory  // 현재 인덱스까지만 잘라낸 기록
```

### 착수 기록

```ts
manager.record(board: Board, move: Move): void
// currentIndex 이후의 redo 기록은 삭제됨
```

### 탐색

```ts
manager.undo(steps: number): void
manager.redo(steps: number): void
manager.undoAll(): void
manager.redoAll(): void
manager.jumpTo(boardIndex: number): void  // 범위 초과 시 Error

manager.canUndo(steps: number): boolean
manager.canRedo(steps: number): boolean
manager.canJumpTo(boardIndex: number): boolean
```

---

## `useSequenceManager` (React Hook)

```ts
import { useSequenceManager } from '@dodagames/go';
```

`SequenceManager`를 React 상태와 동기화하는 훅. 매니저는 `useMemo`로 한 번만 생성한다.

```ts
const manager = useMemo(() => new BasicSequenceManager(new Board(19)), [])

const {
  initialBoard,
  currentBoard,
  currentMove,
  fullSequenceHistory,
  currentSequenceHistory,
  record,     // (board, move) => void
  undo,       // (steps) => void
  redo,       // (steps) => void
  undoAll,
  redoAll,
  canUndo,    // (steps) => boolean — ref 기반, 리렌더 유발 없음
  canRedo,    // (steps) => boolean — ref 기반, 리렌더 유발 없음
  jumpTo,     // (boardIndex) => void
  canJumpTo,  // (boardIndex) => boolean — ref 기반, 리렌더 유발 없음
} = useSequenceManager(manager)
```
