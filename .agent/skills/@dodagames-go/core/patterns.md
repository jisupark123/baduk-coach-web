# Patterns

```ts
import {
  MovePatternExtractor,
  StonePatternExtractor,
  AtariMovePatternMatcher,
  TakeMovePatternMatcher,
  EscapeAtariMovePatternMatcher,
  SuicideMovePatternMatcher,
  SelfAtariMovePatternMatcher,
  FailedEscapedAtariMovePatternMatcher,
  AtariStonePatternMatcher,
} from '@dodagames/go';
```

착수 또는 현재 보드 상태에서 바둑 패턴을 추출하는 모듈.

- **`MovePatternExtractor`** — 특정 착수(Move)에서 발생하는 패턴 분석
- **`StonePatternExtractor`** — 현재 Board 상태에서 돌 배치 패턴 분석

---

## `MovePatternExtractor`

특정 착수가 어떤 패턴인지 분석한다. 원하는 Matcher만 조합해 사용한다.

```ts
class MovePatternExtractor {
  constructor(options: { matchers: MovePatternMatcher[] });
  extract(board: Board, move: Move): MovePattern[];
}
```

- 패스(`move.isPass`)이거나 이미 돌이 있는 자리면 빈 배열 반환
- `Suicide` 패턴이 감지되면 즉시 `[SuicideMovePattern]`만 반환 (다른 패턴 스킵)

### 제공되는 MovePatternMatcher

| Matcher                                | 감지 조건                                    |
| -------------------------------------- | -------------------------------------------- |
| `AtariMovePatternMatcher`              | 착수 후 상대 돌이 단수(활로 1개)가 되는 경우 |
| `TakeMovePatternMatcher`               | 착수로 상대 돌을 따내는 경우                 |
| `EscapeAtariMovePatternMatcher`        | 단수 위기인 내 돌의 활로를 늘리는 경우       |
| `SelfAtariMovePatternMatcher`          | 착수 후 내 돌이 단수가 되는 경우             |
| `FailedEscapedAtariMovePatternMatcher` | 단수 탈출을 시도했지만 실패한 경우           |
| `SuicideMovePatternMatcher`            | 자살수 (착수 후 내 돌이 즉시 따내짐)         |

### 예시

```ts
import { MovePatternExtractor, AtariMovePatternMatcher, TakeMovePatternMatcher } from '@dodagames/go';

const extractor = new MovePatternExtractor({
  matchers: [new AtariMovePatternMatcher(), new TakeMovePatternMatcher()],
});

const patterns = extractor.extract(board, move);
// patterns: MovePattern[] — 각 요소는 { name: MovePatternType, ...추가 필드 }
```

### `MovePatternType`

```ts
type MovePatternType =
  | 'Take'
  | 'Atari'
  | 'EscapeAtari'
  | 'FailedEscapedAtari'
  | 'SelfAtari'
  | 'Suicide'
  | 'Fill'
  | 'Connect';
```

---

## `StonePatternExtractor`

현재 Board 전체에서 돌 배치 패턴을 분석한다.

```ts
class StonePatternExtractor {
  constructor(options: { matchers: StonePatternMatcher[] });
  extract(board: Board): StonePattern[];
  // 유효하지 않은 Board(빈 판 등)면 Error
}
```

### 제공되는 StonePatternMatcher

| Matcher                    | 감지 조건                                 |
| -------------------------- | ----------------------------------------- |
| `AtariStonePatternMatcher` | 보드 위에 단수 상태인 돌 그룹이 있는 경우 |

### `StonePatternType`

```ts
type StonePatternType =
  | 'Atari' | 'Fill' | 'Connect'
  | '3-3 Point' | '3-4 Point' | '4-4 Point'  // (외 다수 정석 패턴)
  | 'Attachment' | 'Hane' | 'Cut' | 'Diagonal' | ...
```

---

## 커스텀 Matcher 구현

```ts
import type { MovePatternMatcher, MovePatternContext, MovePattern } from '@dodagames/go';

class MyMatcher implements MovePatternMatcher {
  match(board: Board, move: Move, context: MovePatternContext): MovePattern | null {
    // 패턴 감지 시 MovePattern 반환, 아니면 null
  }
}
```
