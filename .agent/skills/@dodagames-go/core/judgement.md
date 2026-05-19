# Judgement

```ts
import {
  GameResultCheckerChain,
  CapturedStoneChecker,
  FinishedBoardChecker,
  MinMovesChecker,
  ResignationChecker,
} from '@dodagames/go';
```

`Game`의 종료 조건을 판정하는 모듈.
체인에 등록된 `GameResultChecker`를 순서대로 실행하고, 첫 번째로 결과를 반환한 checker의 값을 사용한다.
모든 checker가 `null`을 반환하면 `{ type: 'Ongoing' }`을 반환한다.

---

## `GameResultCheckerChain`

```ts
class GameResultCheckerChain {
  constructor(checkers: GameResultChecker[]);
  async check(game: Game): Promise<GameResult>;
}
```

### 예시

```ts
import { GameResultCheckerChain, MinMovesChecker, CapturedStoneChecker, ResignationChecker } from '@dodagames/go';

const checker = new GameResultCheckerChain([
  new MinMovesChecker(1), // 최소 1수 이상이어야 종료 가능
  new CapturedStoneChecker(1), // 돌 1개 이상 잡으면 승리
  new ResignationChecker(), // game.result 값으로 불계승 판정
]);

const result = await checker.check(game);
// result.type: 'Ongoing' | 'Resignation' | 'PointsWin' | 'Draw' | 'TimeWin'
```

---

## 제공되는 Checker

| Checker                              | 설명                                                          |
| ------------------------------------ | ------------------------------------------------------------- |
| `CapturedStoneChecker(goal: number)` | 한쪽이 `goal`개 이상의 돌을 잡으면 `Resignation` 판정         |
| `FinishedBoardChecker`               | 연속 두 번의 패스가 있으면 게임 종료로 판정                   |
| `MinMovesChecker(minMoves: number)`  | 총 착수 수가 `minMoves` 미만이면 항상 `null` 반환 (종료 방지) |
| `ResignationChecker`                 | `game.result` 필드가 존재하면 `Resignation` 판정              |

---

## `GameResultChecker` 인터페이스

커스텀 checker 구현 시 참조.

```ts
interface GameResultChecker {
  check(game: Game, context: GameAnalysisContext): Promise<GameResult | null>;
}
```

결과를 판정할 수 있으면 `GameResult`를, 판정 불가면 `null`을 반환한다.

---

## `GameResult` 타입

```ts
type GameResult =
  | { type: 'Ongoing' }
  | { type: 'Draw' }
  | { type: 'Resignation'; winner: Stone }
  | { type: 'PointsWin'; winner: Stone; points: number }
  | { type: 'TimeWin'; winner: Stone };
```
