# VariationSequenceEditor

```ts
import { VariationSequenceEditor, BasicVariationStrategy, useVariationSequenceEditor } from '@dodagames/go';
```

기보 탐색과 **놓아보기(분기)** 기능을 하나의 API로 제공하는 Facade.
일반 착수/탐색 중 언제든 `enterVariation()`으로 분기 모드에 진입할 수 있으며,
`exitVariation()`을 호출하면 원본 기보로 완전히 복귀한다.

---

## 생성

```ts
VariationSequenceEditor.create(
  sequenceManager: SequenceManager,
  moveProcessor: MoveProcessor,
  variationStrategy: VariationStrategy,
  initialTurn?: StoneColor,  // 기본값: 'BLACK'
): VariationSequenceEditor
```

`variationStrategy`는 분기 수순을 관리하는 전략 객체다. 별도 요구사항이 없으면 `BasicVariationStrategy`를 사용한다.

```ts
import {
  VariationSequenceEditor,
  BasicVariationStrategy,
  BasicSequenceManager,
  standardRuleProcessor,
  Board,
} from '@dodagames/go';

const manager = new BasicSequenceManager(new Board(19));
const editor = VariationSequenceEditor.create(manager, standardRuleProcessor, new BasicVariationStrategy());
```

---

## 놓아보기 모드 전환

```ts
editor.isVariationMode: boolean   // 현재 놓아보기 모드 여부

editor.enterVariation(): void     // 놓아보기 모드 진입. 이미 진입 중이면 무시
editor.exitVariation(): void      // 놓아보기 종료, 원본 기보로 복귀. 미진입 상태면 무시
```

놓아보기 모드에서의 착수(`select`)는 원본 `SequenceManager`에 기록되지 않는다.
`exitVariation()` 호출 시 분기 수순은 완전히 폐기된다.

---

## 상태 읽기

놓아보기 모드 여부에 따라 세 가지 수순 뷰를 제공한다.

| getter               | 설명                                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `baseFullHistory`    | 원본 메인 트리의 **전체** 수순. 모드와 무관하게 항상 순수한 기보 데이터                                                                                   |
| `baseCurrentHistory` | 일반 모드일 때는 **현재 탐색 위치**까지의 수순, 놓아보기 모드일 때는 원본 기준 **놓아보기 직전 시점**까지의 수순                                          |
| `activeHistory`      | **현재 사용자 화면에 표시되는 최종 수순**. 일반 모드일 때는 `baseCurrentHistory`와 동일, 놓아보기 모드일 때는 '원본(놓아보기 직전 시점) + 분기 수순' 병합 |
| `activeVariation`    | 놓아보기 분기 수순 중 **현재 탐색 위치까지**만 반환. undo로 뒤로 돌아간 경우 그 시점까지만 포함. 일반 모드에서는 `null`                                   |
| `fullVariation`      | 놓아보기 분기의 **전체** 수순을 반환. undo 상태와 무관하게 분기에 기록된 모든 수순을 포함. 일반 모드에서는 `null`                                         |

`activeVariation`과 `fullVariation`의 차이:

```ts
editor.enterVariation();
editor.select(new Coordinate(1, 1)); // 분기 1수
editor.select(new Coordinate(2, 2)); // 분기 2수
editor.select(new Coordinate(3, 3)); // 분기 3수
editor.undo(2);

editor.activeVariation?.moveHistory.length; // 1  ← 현재 위치까지만
editor.fullVariation?.moveHistory.length;   // 3  ← undo와 무관하게 전체
```

```ts
editor.currentBoard: Board
editor.currentMove: Move | null
editor.currentTurn: StoneColor
```

---

## 착수 / 탐색

```ts
editor.select(coordinate: Coordinate): SequenceHistory | null
// 유효한 착수면 변경된 수순 반환, 착수 불가면 null

editor.altSelect(): SequenceHistory
// Undo 1수

editor.undo(steps: number): SequenceHistory
editor.redo(steps: number): SequenceHistory
editor.undoAll(): SequenceHistory
editor.redoAll(): SequenceHistory

editor.jumpTo(boardIndex: number): SequenceHistory
editor.canUndo(steps: number): boolean
editor.canRedo(steps: number): boolean
editor.canJumpTo(boardIndex: number): boolean

editor.setCurrentTurn(turn: StoneColor): void
```

### 탐색 메소드의 모드 격리

`undo` / `redo` / `undoAll` / `redoAll` / `jumpTo` / `canUndo` / `canRedo` / `canJumpTo`는 **현재 모드의 범위 안에서만** 동작한다.

- **일반 모드**: 원본 메인 트리 내에서만 이동
- **놓아보기 모드**: 분기 트리 내에서만 이동. `undoAll()`을 호출해도 원본 기보의 시작점이 아닌 분기 시작점(놓아보기 진입 시점)까지만 되감긴다

원본 기보의 특정 시점으로 이동하려면 반드시 `exitVariation()`을 먼저 호출해야 한다.

```ts
// 놓아보기 모드에서 원본 2수째로 이동하려면
editor.exitVariation();
editor.jumpTo(2);
```

---

## React 훅: `useVariationSequenceEditor`

에디터 인스턴스를 React 상태와 동기화하는 훅.
에디터는 `useMemo`로 한 번만 생성한다.

```ts
const editor = useMemo(
  () => VariationSequenceEditor.create(manager, standardRuleProcessor, new BasicVariationStrategy()),
  [],
);

const {
  // 상태
  currentBoard,
  currentMove,
  currentTurn,
  baseFullHistory,
  baseCurrentHistory,
  activeHistory,
  activeVariation,  // 현재 위치까지의 분기 수순 (undo 반영)
  fullVariation,    // 전체 분기 수순 (undo 무관)
  isVariationMode,

  // 놓아보기
  enterVariation,
  exitVariation,

  // 착수 / 탐색
  select, // (coord) => SequenceHistory | null
  altSelect, // () => SequenceHistory
  undo, // (steps) => SequenceHistory
  redo, // (steps) => SequenceHistory
  undoAll,
  redoAll,
  canUndo, // (steps) => boolean  — ref 기반, 리렌더 유발 없음
  canRedo, // (steps) => boolean  — ref 기반, 리렌더 유발 없음
  setCurrentTurn,
} = useVariationSequenceEditor(editor);
```

> `canUndo` / `canRedo`는 `editorRef`에 직접 바인딩된 함수라 호출해도 리렌더를 유발하지 않는다.

### CanvasBoard 연결 예시

```tsx
<CanvasBoard
  board={currentBoard}
  currentMove={currentMove ?? undefined}
  sequenceHistory={activeHistory}
  onSelect={(coord) => select(coord)}
  onAltSelect={() => altSelect()}
  boardStyleConfig={woodBoardStyleConfig}
  stoneStyleConfig={classicStoneStyleConfig}
  hoverPreview={isVariationMode ? currentTurn : null}
/>
```
