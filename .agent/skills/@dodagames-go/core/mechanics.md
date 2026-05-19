# Mechanics

```ts
import {
  MoveProcessor,
  standardRuleProcessor,
  standardRuleWithoutKoProcessor,
  BoardRuleHelper,
  basicMoveValidator,
  basicBoardValidator,
  koMoveValidator,
  standardMoveUpdater,
} from '@dodagames/go';
```

착수 유효성 검사 및 보드 업데이트(따냄 처리 등) 로직.

---

## `MoveProcessor`

착수 가능 여부 판단 + 보드 업데이트를 하나로 묶는 클래스.

```ts
class MoveProcessor {
  constructor(validators: MoveValidator[], updater: MoveUpdater);

  validateMove(board: Board, move: Move, boardHistory: readonly Board[]): boolean;
  validateMoveAndUpdate(board: Board, move: Move, boardHistory: readonly Board[]): Board | null;
  // 유효한 착수면 업데이트된 새 Board 반환, 아니면 null
}
```

### 미리 구성된 프로세서

```ts
standardRuleProcessor; // 기본 규칙 + 패(Ko) 규칙 적용
standardRuleWithoutKoProcessor; // 기본 규칙만 적용 (패 없음)
```

대부분의 경우 `standardRuleProcessor`를 그대로 사용하면 된다.
커스텀 규칙이 필요한 경우 `new MoveProcessor([...validators], updater)`로 직접 조립한다.

### 커스텀 조립 예시

```ts
import { MoveProcessor, basicMoveValidator, koMoveValidator, standardMoveUpdater } from '@dodagames/go';

const myProcessor = new MoveProcessor([basicMoveValidator, koMoveValidator], standardMoveUpdater);
```

---

## `BoardRuleHelper`

보드 분석용 정적 유틸리티. 인스턴스 생성 불가.

```ts
BoardRuleHelper.libertyCount(board: Board, coordinate: Coordinate): number
// 해당 좌표 돌의 활로(liberties) 수

BoardRuleHelper.liberties(board: Board, coordinate: Coordinate): HashSet<Coordinate>
// 활로 좌표 집합. 빈 좌표에 호출하면 Error

BoardRuleHelper.stoneChain(board: Board, coordinate: Coordinate): HashSet<Coordinate>
// 연결된 같은 색 돌 집합 (연결된 돌 전체)

BoardRuleHelper.adjacentCoordinates(board: Board, coordinate: Coordinate): HashSet<Coordinate>
// 상하좌우 4방향 좌표 (범위 내 좌표만)

BoardRuleHelper.matchingAdjacentCoordinates(board: Board, coordinate: Coordinate, stone: Stone): HashSet<Coordinate>
// 인접 좌표 중 특정 Stone 값인 좌표만

BoardRuleHelper.allLiberties(board: Board): HashMap<HashSet<Coordinate>, HashSet<Coordinate>>
// 보드 전체 돌 그룹별 활로 맵 (chain → liberties)
```

---

## 인터페이스

직접 사용하기보다는 커스텀 구현 시 참조.

```ts
interface MoveValidator {
  isValidMove(board: Board, move: Move, boardHistory: readonly Board[]): boolean;
}

interface MoveUpdater {
  placeMove(board: Board, move: Move): Board;
}

interface BoardValidator {
  isValidBoard(board: Board): boolean;
}
```
