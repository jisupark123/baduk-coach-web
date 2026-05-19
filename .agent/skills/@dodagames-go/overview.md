# doda-go 개요

바둑 게임 로직과 React UI를 제공하는 TypeScript 라이브러리.

```ts
import { ... } from '@dodagames/go'
```

---

## 도메인 구성

| 도메인                | 주요 export                                                         | 스킬 문서                                  |
| --------------------- | ------------------------------------------------------------------- | ------------------------------------------ |
| **Core / Primitives** | `Stone`, `Coordinate`, `Move`                                       | [core/primitives.md](./core/primitives.md) |
| **Core / Board**      | `Board`                                                             | [core/board.md](./core/board.md)           |
| **Core / Game**       | `Game`, `GameResult`                                                | [core/game.md](./core/game.md)             |
| **Core / Mechanics**  | `MoveProcessor`, `standardRuleProcessor`, `BoardRuleHelper`         | [core/mechanics.md](./core/mechanics.md)   |
| **Core / History**    | `SequenceHistory`, `BasicSequenceManager`                           | [core/history.md](./core/history.md)       |
| **Core / Judgement**  | `GameResultCheckerChain`, `CapturedStoneChecker` 등                 | [core/judgement.md](./core/judgement.md)   |
| **Core / Patterns**   | `MovePatternExtractor`, `StonePatternExtractor`                     | [core/patterns.md](./core/patterns.md)     |
| **Editors**           | `PlaceModeSequenceEditor`, `VariationSequenceEditor`, `BoardEditor` | [editors/overview.md](./editors/overview.md) · [editors/variation-sequence-editor.md](./editors/variation-sequence-editor.md) |
| **UI / React**        | `CanvasBoard`, 레이어, 훅                                           | [ui/canvas-board.md](./ui/canvas-board.md) · [ui/layers.md](./ui/layers.md) · [ui/drawing.md](./ui/drawing.md) · [ui/styling.md](./ui/styling.md) · [ui/hooks.md](./ui/hooks.md) |
| **Formatters**        | `GameSgfFormatter`, `sabakiSgfAdapter`                              | [formatters/sgf.md](./formatters/sgf.md)   |
| **Sound**             | `SoundProvider`, `StoneSoundManager`                                | [sound/overview.md](./sound/overview.md)   |

---

## 핵심 흐름

### 게임 진행 (불변 방식)

`Game`은 불변 값 객체다. 착수할 때마다 새로운 `Game` 인스턴스를 반환한다.

```ts
import { Game, standardRuleProcessor, SequenceHistory, Board, Coordinate } from '@dodagames/go';

const history = SequenceHistory.fromInitialBoard(new Board(19));
let game = new Game(history, standardRuleProcessor);

const next = game.playMove(new Coordinate(3, 3)); // 유효하지 않으면 null
if (next) game = next;
```

### 수순 탐색 (뮤터블 방식)

`BasicSequenceManager`는 undo/redo가 필요한 편집 환경에서 사용한다.

```ts
import { BasicSequenceManager, Board } from '@dodagames/go';

const manager = new BasicSequenceManager(new Board(9));
manager.record(newBoard, move);
manager.undo(1);
manager.redo(1);
```

### 착수 패턴 분석

```ts
import { MovePatternExtractor, AtariMovePatternMatcher, TakeMovePatternMatcher } from '@dodagames/go';

const extractor = new MovePatternExtractor({
  matchers: [new AtariMovePatternMatcher(), new TakeMovePatternMatcher()],
});
const patterns = extractor.extract(board, move);
```
