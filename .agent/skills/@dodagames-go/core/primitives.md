# Primitives

```ts
import { Stone, Coordinate, Move, StoneColor, oppositeStoneColor } from '@dodagames/go';
```

바둑판의 기본 데이터 단위. 프로젝트 전반에서 공통으로 사용된다.

---

## `Stone`

바둑판 위 한 칸의 상태를 나타내는 값.

```ts
const Stone = { EMPTY: 'EMPTY', BLACK: 'BLACK', WHITE: 'WHITE' } as const;
type Stone = 'EMPTY' | 'BLACK' | 'WHITE';
type StoneColor = 'BLACK' | 'WHITE'; // EMPTY 제외. 착수 주체를 나타낼 때 사용
```

```ts
oppositeStoneColor(color: StoneColor): StoneColor
```

---

## `Coordinate`

판 위의 좌표. `(y, x)` 순서이며 좌상단이 `(0, 0)`.

```ts
class Coordinate {
  readonly y: number;
  readonly x: number;
  constructor(y: number, x: number);
}
```

`ValueObject`를 구현하므로 `HashSet<Coordinate>` 등에서 값 비교가 가능하다.

---

## `Move`

`Coordinate`를 상속하며 돌 색(`StoneColor`)을 추가로 가진다. 한 번의 착수를 나타낸다.

```ts
class Move extends Coordinate {
  readonly stone: StoneColor;
  constructor(y: number, x: number, stone: StoneColor);
  constructor(coord: Coordinate, stone: StoneColor);

  static pass(stone: StoneColor): Move; // 패스 착수 생성 (y=-1, x=-1)
  get isPass(): boolean;
}
```
