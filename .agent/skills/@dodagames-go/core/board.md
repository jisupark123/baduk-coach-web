# Board

```ts
import { Board } from '@dodagames/go'
```

바둑판의 돌 배치 상태를 나타내는 **불변(immutable) 값 객체**.
모든 변경 메서드는 원본을 수정하지 않고 새로운 `Board` 인스턴스를 반환한다.

> 관련 타입(`Stone`, `Coordinate`, `Move`)은 [primitives.md](./primitives.md) 참고.

---

## 생성

```ts
new Board(dimension: number)                 // 빈 판 생성
Board.fromAscii(asciiBoard: string): Board   // ASCII 문자열로 생성 ('+' = 빈칸, 'x' = 흑, 'o' = 백)
```

---

## 읽기

```ts
board.dimension: number                        // 판 크기 (9, 13, 19 등)
board.get(y: number, x: number): Stone
board.get(coord: Coordinate): Stone
board.isEmpty(): boolean
board.countStones(stone: Stone): number        // 특정 색 돌 개수
board.toMoves(): HashSet<Move>                 // 놓인 모든 돌을 Move 집합으로
board.emptyCoordinates(): HashSet<Coordinate>  // 빈 좌표 집합
```

## 쓰기 (새 Board 반환)

```ts
board.setMove(move: Move): Board
board.setMoves(moves: Iterable<Move>): Board
board.removeStone(coord: Coordinate): Board
board.removeStones(coords: Iterable<Coordinate>): Board
```

## 비교 / 복사

```ts
board.equals(other: unknown): boolean
board.clone(): Board
board.toAscii(): string   // 디버깅용 ASCII 변환
```

---

## 예시

```ts
const board = new Board(9)
const next = board.setMove(new Move(3, 3, Stone.BLACK))
const afterCapture = next.removeStones([new Coordinate(3, 3)])

// 테스트용 ASCII 생성 (공백 무시, '+' 빈칸, 'x' 흑, 'o' 백)
const testBoard = Board.fromAscii(`
  +++
  +x+
  +++
`)
```
