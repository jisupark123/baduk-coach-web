# Game

```ts
import { Game, GameResult, standardRuleProcessor } from '@dodagames/go';
```

대국의 전체 상태를 담는 **불변(immutable) 값 객체**.
착수/패스 시 새로운 `Game` 인스턴스를 반환한다.

> `Board`, `SequenceHistory`, `MoveProcessor`를 조합한 최상위 게임 모델이다.
> 관련 문서: [board.md](./board.md), [history.md](./history.md), [mechanics.md](./mechanics.md)

---

## 생성

```ts
new Game(
  sequenceHistory: SequenceHistory,
  moveProcessor: MoveProcessor,
  currentTurn?: StoneColor,   // 기본값: Stone.BLACK
  komi?: number,              // 기본값: 6.5
  capturedByBlack?: number,
  capturedByWhite?: number,
  playerBlack?: string,
  playerWhite?: string,
  result?: string,
  comments?: readonly string[],
)
```

대부분의 경우 `standardRuleProcessor`를 그대로 사용한다.

```ts
import { Game, SequenceHistory, Board, standardRuleProcessor } from '@dodagames/go';

const game = new Game(SequenceHistory.fromInitialBoard(new Board(19)), standardRuleProcessor);
```

---

## 상태 읽기

```ts
game.dimension: number
game.currentTurn: StoneColor
game.komi: number
game.capturedByBlack: number
game.capturedByWhite: number
game.playerBlack?: string
game.playerWhite?: string
game.result?: string
game.comments: readonly string[]

game.currentBoard: Board          // 현재 국면
game.initialBoard: Board          // 시작 국면
game.boardHistory: Board[]        // 모든 국면 배열
game.moveHistory: Move[]          // 모든 착수 배열
game.lastMove: Move | null
game.totalMovesCount: number
```

## 특정 수 조회

```ts
game.moveAt(moveIndex: number): { move: Move; boardBefore: Board; boardAfter: Board }
// moveIndex는 0-based. 범위 초과 시 Error.
```

---

## 착수 / 패스

```ts
game.playMove(coordinate: Coordinate): Game | null
// 유효한 착수면 새 Game 반환, 착수 불가(착수금지, 코 등)면 null 반환

game.passTurn(): Game
// 항상 성공. 새 Game 반환
```

---

## 주석

```ts
game.setComment(index: number, comment: string): Game
// index: 0 = 초기 상태, 1 = 1수 후, ...
// 범위 초과 시 Error
```

---

## `GameResult`

```ts
type GameResult =
  | { type: 'Ongoing' }
  | { type: 'Draw' }
  | { type: 'Resignation'; winner: Stone }
  | { type: 'PointsWin'; winner: Stone; points: number }
  | { type: 'TimeWin'; winner: Stone };
```

`GameResultCheckerChain`으로 판정한다 → [judgement.md](./judgement.md) 참고.

---

## 예시

```ts
let game = new Game(SequenceHistory.fromInitialBoard(new Board(9)), standardRuleProcessor);

game = game.playMove(new Coordinate(3, 3)) ?? game; // 착수 실패 시 원본 유지
game = game.passTurn();
```
