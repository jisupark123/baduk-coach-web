# SGF Formatters

```ts
import {
  GameSgfFormatter,
  BoardSgfFormatter,
  moveSgfFormatter,
  coordinateSgfFormatter,
  sabakiSgfAdapter,
} from '@dodagames/go';
```

`Game` / `Board` / `Move` / `Coordinate` 객체와 SGF 문자열 간의 상호 변환.
모든 포매터는 `Formatter<T, R>` 인터페이스를 구현한다.

```ts
interface Formatter<T, R = string> {
  format(target: T): R; // 객체 → SGF 문자열
  parse(source: R): T; // SGF 문자열 → 객체
}
```

---

## `SgfParser` / `sabakiSgfAdapter`

SGF 문자열의 파싱/직렬화를 담당하는 저수준 파서.
`GameSgfFormatter`, `BoardSgfFormatter` 생성 시 주입해야 한다.

```ts
interface SgfParser {
  parse(sgfString: string): SgfNode[];
  stringify(nodes: SgfNode[]): string;
}

interface SgfNode {
  properties: { [key: string]: string[] };
  children: SgfNode[];
}
```

`sabakiSgfAdapter`는 `@sabaki/sgf` 라이브러리를 래핑한 싱글톤 구현체다.
별도 구현이 필요한 경우가 아니면 항상 이것을 사용한다.

```ts
import { sabakiSgfAdapter } from '@dodagames/go';
// sabakiSgfAdapter: SgfParser
```

---

## `GameSgfFormatter`

`Game` ↔ SGF 문자열 변환. 수순, 메타데이터(덤·플레이어·결과), 주석을 모두 처리한다.

```ts
class GameSgfFormatter {
  constructor(sgfParser: SgfParser, moveProcessor: MoveProcessor);
  format(target: Game): string; // Game → SGF 문자열
  parse(source: string): Game; // SGF 문자열 → Game. 파싱 실패 시 Error
}
```

### 예시

```ts
import { GameSgfFormatter, sabakiSgfAdapter, standardRuleProcessor } from '@dodagames/go';

const formatter = new GameSgfFormatter(sabakiSgfAdapter, standardRuleProcessor);

// Game → SGF
const sgfString = formatter.format(game);
// "(;FF[4]GM[1]SZ[19]KM[6.5]PB[홍길동]...;B[pd];W[dp]...)"

// SGF → Game
const game = formatter.parse(sgfString);
```

### `parse` 동작 상세

- `SZ` 없으면 19로 간주, `KM` 없으면 6.5로 간주
- `AB` / `AW` 속성으로 초기 배치 복원
- 변형(Variation)이 있는 SGF는 첫 번째 자식 노드(메인 수순)만 파싱
- 각 노드의 `C` 속성을 `game.comments`에 반영
- `PB`, `PW`, `RE` 속성을 `playerBlack`, `playerWhite`, `result`에 반영

---

## `BoardSgfFormatter`

`Board` ↔ SGF 문자열 변환. 수순 없이 보드 배치 상태만 처리한다.

```ts
class BoardSgfFormatter {
  constructor(sgfParser: SgfParser);
  format(target: Board): string;
  parse(source: string): Board;
}
```

### 예시

```ts
import { BoardSgfFormatter, sabakiSgfAdapter } from '@dodagames/go';

const formatter = new BoardSgfFormatter(sabakiSgfAdapter);

const sgf = formatter.format(board);
// "(;FF[4]GM[1]SZ[9]AP[DodaGo:1.0]AB[aa][bb]AW[cc])"

const board = formatter.parse(sgf);
```

---

## `moveSgfFormatter`

`Move` ↔ SGF 착수 조각 문자열 변환. 싱글톤.

```ts
moveSgfFormatter.format(move: Move): string
// Move(3, 15, BLACK) → ";B[pd]"
// Move.pass(WHITE)   → ";W[]"

moveSgfFormatter.parse(source: string): Move
// ";B[pd]" → Move(3, 15, BLACK)
// ";W[]"   → Move.pass(WHITE)
// 형식 불일치 시 Error
```

전체 SGF가 아닌 단일 착수 노드 문자열(`";B[xx]"`)만 처리한다.

---

## `coordinateSgfFormatter`

`Coordinate` ↔ SGF 좌표 문자열 변환. 싱글톤.

```ts
coordinateSgfFormatter.format(coord: Coordinate): string
// Coordinate(y=3, x=15) → "pd"

coordinateSgfFormatter.parse(source: string): Coordinate
// "pd" → Coordinate(y=3, x=15)
// 잘못된 문자 포함 시 Error
```

### SGF 좌표 규칙

SGF는 `[column][row]` = `[x][y]` 순서로 좌표를 표기한다.
`'a'`~`'z'` = 0~25, `'A'`~`'Z'` = 26~51.

| Coordinate    | SGF    |
| ------------- | ------ |
| `(y=0, x=0)`  | `"aa"` |
| `(y=3, x=15)` | `"pd"` |
| `(y=0, x=18)` | `"sa"` |
