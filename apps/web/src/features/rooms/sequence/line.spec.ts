import { Board, Move, SequenceHistory, Stone, oppositeStoneColor, type StoneColor } from '@dodagames/go';
import { describe, expect, it } from 'vitest';

import type { BoardOp } from '@/features/rooms/board/op-types';
import { SequenceLine } from '@/features/rooms/sequence/line';
import { coordKey } from '@/features/rooms/sequence/replay';

const play = (seq: number, y: number, x: number, stone: StoneColor, actorId = 'u1'): BoardOp => ({
  seq,
  actorId,
  kind: 'play',
  payload: { y, x, stone },
});

/** 원본 수순 — 흑 (3,3) · 백 (15,15) · 흑 (3,15) */
const baseHistory = (): SequenceHistory =>
  SequenceLine.main(new Board(19), [play(1, 3, 3, 'BLACK'), play(2, 15, 15, 'WHITE'), play(3, 3, 15, 'BLACK')]).history;

type Phase = {
  name: string;
  make: (ops: readonly BoardOp[], viewIndex?: number) => SequenceLine;
  startTurn: StoneColor;
};

const phases: Phase[] = [
  {
    name: '원 국면',
    make: (ops, viewIndex) => SequenceLine.main(new Board(19), ops, viewIndex),
    startTurn: Stone.BLACK,
  },
  {
    name: '분기 국면',
    make: (ops, viewIndex) => SequenceLine.branch(baseHistory(), 3, ops, viewIndex),
    startTurn: Stone.WHITE,
  },
];

/** 시작 차례에서 번갈아 가며 `index` 번째(0부터) 수의 색 */
const stoneAt = (startTurn: StoneColor, index: number): StoneColor =>
  index % 2 === 0 ? startTurn : oppositeStoneColor(startTurn);

/** (9,9) 부터 가로로 `count` 수를 번갈아 둔 로그 */
const rowOps = (startTurn: StoneColor, count: number, actorId = 'u1'): BoardOp[] =>
  Array.from({ length: count }, (_, i) => play(i + 1, 9, 9 + i, stoneAt(startTurn, i), actorId));

describe.each(phases)('SequenceLine · $name 공통', ({ make, startTurn }) => {
  const other = oppositeStoneColor(startTurn);

  describe('읽기', () => {
    it('빈 로그면 총 수 0, 재생 위치 0, 시작 차례다', () => {
      const line = make([]);

      expect(line.totalMoves).toBe(0);
      expect(line.viewIndex).toBe(0);
      expect(line.currentMove).toBeNull();
      expect(line.currentTurn).toBe(startTurn);
      expect(line.movesAhead).toBe(0);
    });

    it('viewIndex 는 로그 길이로 클램프된다', () => {
      const ops = rowOps(startTurn, 2);

      expect(make(ops, 99).viewIndex).toBe(2);
      expect(make(ops, -5).viewIndex).toBe(0);
    });

    it('board · currentMove 는 현재 재생 위치를 따른다', () => {
      const ops = rowOps(startTurn, 2);
      const line = make(ops, 1);

      expect(line.board.get({ y: 9, x: 9 })).toBe(startTurn);
      expect(line.board.get({ y: 9, x: 10 })).toBe(Stone.EMPTY);
      expect(line.currentMove).toMatchObject({ y: 9, x: 9, stone: startTurn });
      expect(make(ops, 0).currentMove).toBeNull();
    });

    it('visible 은 viewIndex 까지만 담고, 같은 인스턴스에서는 같은 참조를 준다', () => {
      const line = make(rowOps(startTurn, 2), 1);

      expect(line.visible.moves).toHaveLength(1);
      expect(line.visible).toBe(line.visible);
    });

    it('currentTurn 은 되감은 위치를 따른다', () => {
      const line = make(rowOps(startTurn, 2), 2);

      expect(line.withViewIndex(2).currentTurn).toBe(startTurn);
      expect(line.withViewIndex(1).currentTurn).toBe(other);
      // 되감아 처음까지 돌아가면 시작 차례로 돌아간다
      expect(line.withViewIndex(0).currentTurn).toBe(startTurn);
    });

    it('movesAhead 는 현재 위치 뒤에 남은 수의 개수다', () => {
      const ops = rowOps(startTurn, 3);

      expect(make(ops, 3).movesAhead).toBe(0);
      expect(make(ops, 1).movesAhead).toBe(2);
      expect(make(ops, 0).movesAhead).toBe(3);
    });

    it('lastSeq 는 로그의 마지막 seq 다 — 빈 로그면 0', () => {
      expect(make([]).lastSeq).toBe(0);
      expect(make(rowOps(startTurn, 3)).lastSeq).toBe(3);
    });

    it('규칙 위반으로 버려진 op 이라도 lastSeq 는 그 seq 그대로다', () => {
      // 두 번째 op 은 첫 op 이 이미 차지한 자리라 버려진다
      const line = make([play(1, 9, 9, startTurn), play(2, 9, 9, other)]);

      expect(line.rejected).toEqual([2]);
      expect(line.lastSeq).toBe(2);
    });
  });

  describe('moveTo', () => {
    const ops = rowOps(startTurn, 2);

    it('제자리면 null', () => {
      expect(make(ops, 0).moveTo(0)).toBeNull();
    });

    it('범위를 넘기면 클램프되어 totalMoves 로 이동한다', () => {
      expect(make(ops, 0).moveTo(99)?.viewIndex).toBe(2);
    });

    it('클램프 결과가 현재와 같으면 null', () => {
      const line = make(ops, 2);

      expect(line.moveTo(99)).toBeNull();
      expect(line.moveTo(-5)).not.toBeNull();
    });

    it('원본 인스턴스는 바뀌지 않는다', () => {
      const line = make(ops, 0);

      line.moveTo(2);

      expect(line.viewIndex).toBe(0);
    });
  });

  describe('withViewIndex · withOps 캐시 공유', () => {
    it('withViewIndex 는 재생 결과(history)를 그대로 물려받는다', () => {
      const line = make(rowOps(startTurn, 2), 0);

      void line.history; // 재생 캐시를 미리 채워 둔다

      expect(line.withViewIndex(1).history).toBe(line.history);
    });

    it('withOps 는 새로 재생한다', () => {
      const ops = rowOps(startTurn, 1);
      const line = make(ops, 0);

      void line.history;

      const changed = line.withOps(rowOps(startTurn, 2));

      expect(changed.history).not.toBe(line.history);
      expect(changed.totalMoves).toBe(2);
    });
  });

  describe('receive', () => {
    const ops = rowOps(startTurn, 3);

    it('다음 seq 는 apply', () => {
      const arrival = make(ops.slice(0, 2), 2).receive(ops[2]!, 0);

      expect(arrival.kind).toBe('apply');
      if (arrival.kind !== 'apply') throw new Error('unreachable');
      expect(arrival.line.ops).toHaveLength(3);
    });

    it('이미 반영한 seq 는 duplicate', () => {
      expect(make(ops, 3).receive(ops[1]!, 0).kind).toBe('duplicate');
    });

    it('seq 가 두 칸 뛰면 resync', () => {
      expect(make(ops.slice(0, 1), 1).receive(ops[2]!, 0).kind).toBe('resync');
    });

    it('truncated > 0 이고 seq 가 뒤로 오면 truncate — 그 seq 이상을 버리고 이어붙인다', () => {
      const replacement = play(2, 5, 5, other, 'carol');
      const arrival = make(ops, 3).receive(replacement, 2);

      expect(arrival.kind).toBe('truncate');
      if (arrival.kind !== 'truncate') throw new Error('unreachable');
      expect(arrival.line.ops.map((op) => op.seq)).toEqual([1, 2]);
    });

    it('receive 는 rawViewIndex 를 바꾸지 않는다 — 클램프로 줄어들 수는 있다', () => {
      const replacement = play(2, 5, 5, other, 'carol');
      const arrival = make(ops, 3).receive(replacement, 2);

      if (arrival.kind !== 'truncate') throw new Error('unreachable');
      expect(arrival.line.totalMoves).toBe(2);
      expect(arrival.line.viewIndex).toBe(2);
    });
  });

  describe('play', () => {
    it('마지막 수에서 두면 뒤에 이어붙고 재생 위치가 따라간다', () => {
      const result = make([], 0).play({ y: 9, x: 9 }, 'alice')!;

      expect(result).not.toBeNull();
      expect(result.expectedIndex).toBe(0);
      expect(result.payload).toEqual({ y: 9, x: 9, stone: startTurn });
      expect(result.line.ops.at(-1)).toEqual({ seq: 1, actorId: 'alice', kind: 'play', payload: result.payload });
      expect(result.line.viewIndex).toBe(1);
      expect(result.line.board.get({ y: 9, x: 9 })).toBe(startTurn);
      expect(result.line.actors.get(coordKey(9, 9))).toBe('alice');
    });

    it('중간에서 두면 뒤 수순이 잘린다', () => {
      const result = make(rowOps(startTurn, 3), 1).play({ y: 5, x: 5 }, 'bob')!;

      expect(result).not.toBeNull();
      expect(result.line.ops.map((op) => op.seq)).toEqual([1, 2]);
      expect(result.line.totalMoves).toBe(2);
      expect(result.line.viewIndex).toBe(2);
    });

    it('이미 돌이 있는 자리는 null, 원본 인스턴스는 불변이다', () => {
      const line = make([play(1, 9, 9, startTurn)], 1);

      expect(line.play({ y: 9, x: 9 }, 'bob')).toBeNull();
      expect(line.totalMoves).toBe(1);
      expect(line.viewIndex).toBe(1);
    });

    it('captured 는 따낸 돌 수다', () => {
      expect(make([], 0).play({ y: 9, x: 9 }, 'alice')!.captured).toBe(0);

      // 시작 차례 쪽 (0,1) · 상대 (0,0) 으로 만든 뒤 시작 차례 쪽이 (1,0) 을 두면 한 점을 따낸다
      const line = make([play(1, 0, 1, startTurn), play(2, 0, 0, other)], 2);

      expect(line.play({ y: 1, x: 0 }, 'alice')!.captured).toBe(1);
    });

    it('실패를 가정한 롤백은 이전 인스턴스를 그대로 쓰는 것으로 끝난다', () => {
      const line = make([], 0);

      line.play({ y: 9, x: 9 }, 'alice');

      // 서버 실패를 가정 — line(이전 인스턴스)을 그대로 쓰면 착수 전과 같다
      expect(line.ops).toHaveLength(0);
      expect(line.viewIndex).toBe(0);
    });

    it('OCC — 같은 수순에서 동시에 둔 두 결과는 같은 expectedIndex 를 갖는다', () => {
      const line = make([], 0);

      const aliceResult = line.play({ y: 9, x: 9 }, 'alice')!;
      const bobResult = line.play({ y: 9, x: 10 }, 'bob')!;

      expect(aliceResult.expectedIndex).toBe(bobResult.expectedIndex);

      // 서버가 alice 의 결과를 진실로 채택했다고 가정 — bob 은 그 수순을 받아 다시 둔다
      const bobRetry = aliceResult.line.play({ y: 9, x: 10 }, 'bob')!;

      expect(bobRetry.expectedIndex).toBe(aliceResult.expectedIndex + 1);
    });
  });

  describe('actors', () => {
    it('같은 인스턴스에서 같은 참조를 주고, 되감으면 그 뒤 착수자가 빠진다', () => {
      const ops = [play(1, 9, 9, startTurn, 'alice'), play(2, 9, 10, other, 'bob')];
      const line = make(ops, 2);

      expect(line.actors).toBe(line.actors);
      expect(line.actors).toEqual(
        new Map([
          [coordKey(9, 9), 'alice'],
          [coordKey(9, 10), 'bob'],
        ]),
      );
      expect(line.withViewIndex(1).actors).toEqual(new Map([[coordKey(9, 9), 'alice']]));
    });
  });

  describe('규칙', () => {
    it('따냄을 반영한다', () => {
      const line = make([play(1, 0, 1, startTurn), play(2, 0, 0, other), play(3, 1, 0, startTurn)], 3);

      expect(line.rejected).toEqual([]);
      expect(line.board.get({ y: 0, x: 0 })).toBe(Stone.EMPTY);
      expect(line.board.get({ y: 0, x: 1 })).toBe(startTurn);
    });

    it('자살수는 rejected 로 버리고 계속 진행한다', () => {
      const line = make([
        play(1, 0, 1, startTurn),
        play(2, 9, 9, other),
        play(3, 1, 0, startTurn),
        play(4, 0, 0, other), // 활로 0 → 자살수
        play(5, 9, 10, startTurn),
      ]);

      expect(line.rejected).toEqual([4]);
      expect(line.totalMoves).toBe(4);
    });

    it('패스는 반상을 그대로 두고 수순에만 남는다', () => {
      const line = make(
        [play(1, 9, 9, startTurn), { seq: 2, actorId: 'u1', kind: 'pass', payload: { stone: other } }],
        2,
      );

      expect(line.totalMoves).toBe(2);
      expect(line.currentMove && Move.isPass(line.currentMove)).toBe(true);
      expect(line.history.boards[1]?.equals(line.history.boards[2])).toBe(true);
      expect(line.currentTurn).toBe(startTurn);
    });
  });
});

describe('SequenceLine · 원 국면 전용', () => {
  /** 패 모양 — 8수 뒤 흑 (1,2) 가 백 (1,1) 을 따낸 상태. 백이 (1,1) 을 되따내면 패 위반이다 */
  const koOps = [
    play(1, 0, 1, 'BLACK'),
    play(2, 0, 2, 'WHITE'),
    play(3, 1, 0, 'BLACK'),
    play(4, 1, 3, 'WHITE'),
    play(5, 2, 1, 'BLACK'),
    play(6, 2, 2, 'WHITE'),
    play(7, 1, 1, 'WHITE'),
    play(8, 1, 2, 'BLACK'),
  ];

  it('시작 차례는 흑이다', () => {
    expect(SequenceLine.main(new Board(9)).currentTurn).toBe(Stone.BLACK);
  });

  it('초기 반상이 빈 판이 아니어도 첫 차례는 흑이다', () => {
    const initial = SequenceLine.main(new Board(9), [play(1, 4, 4, 'BLACK')]).history.lastBoard;
    const line = SequenceLine.main(initial);

    expect(line.board.get({ y: 4, x: 4 })).toBe(Stone.BLACK);
    expect(line.currentTurn).toBe(Stone.BLACK);
  });

  it('수순 안의 패 되따냄은 rejected 로 버린다', () => {
    const line = SequenceLine.main(new Board(9), [...koOps, play(9, 1, 1, 'WHITE')]);

    expect(line.rejected).toEqual([9]);
    expect(line.totalMoves).toBe(8);
  });

  it('패 되따냄 착수는 null, 다른 자리는 둘 수 있다', () => {
    const line = SequenceLine.main(new Board(9), koOps, 8);

    expect(line.board.get({ y: 1, x: 1 })).toBe(Stone.EMPTY);
    expect(line.play({ y: 1, x: 1 }, 'white-user')).toBeNull();
    expect(line.play({ y: 8, x: 8 }, 'white-user')).not.toBeNull();
  });

  it('중간에서 둔 결과는 같은 로그를 잘라 새로 재생한 것과 같은 반상이다', () => {
    const ops = rowOps(Stone.BLACK, 3);
    const line = SequenceLine.main(new Board(19), ops, 1);
    const result = line.play({ y: 5, x: 5 }, 'bob')!;
    const rebuilt = SequenceLine.main(new Board(19), [ops[0]!, result.line.ops[1]!], 2);

    expect(result.line.board.equals(rebuilt.board)).toBe(true);
    expect(result.line.history.moves).toHaveLength(2);
    expect(result.line.rejected).toEqual([]);
  });
});

describe('SequenceLine · 분기 국면 전용', () => {
  it('빈 로그로 열면 분기 기준점의 반상 위에 선다', () => {
    const line = SequenceLine.branch(baseHistory(), 2, []);

    expect(line.totalMoves).toBe(0);
    expect(line.viewIndex).toBe(0);
    expect(line.board.get({ y: 3, x: 3 })).toBe(Stone.BLACK);
    expect(line.board.get({ y: 15, x: 15 })).toBe(Stone.WHITE);
    // 3수째 돌은 아직 없다
    expect(line.board.get({ y: 3, x: 15 })).toBe(Stone.EMPTY);
  });

  it('분기 수순만 담는다 — 번호가 1부터 매겨지도록', () => {
    const line = SequenceLine.branch(baseHistory(), 3, [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')], 2);

    expect(line.history.moves).toHaveLength(2);
    expect(line.history.boards).toHaveLength(3);
    expect(line.visible.moves).toHaveLength(2);
  });

  it('시작 차례는 원본 분기점의 차례를 잇는다', () => {
    const base = baseHistory();

    // 3수(흑)까지 뒀으니 다음은 백
    expect(SequenceLine.branch(base, 3, []).currentTurn).toBe(Stone.WHITE);
    // 2수(백)까지만 본 시점에서 갈라지면 다음은 흑
    expect(SequenceLine.branch(base, 2, []).currentTurn).toBe(Stone.BLACK);
  });

  it('패 되따냄은 null — 패 판정이 원본 구간까지 거슬러 본다', () => {
    // 원본 7수: 흑백이 패 모양을 만들고 마지막에 백이 (1,1) 에 선다
    const base = SequenceLine.main(new Board(9), [
      play(1, 0, 1, 'BLACK'),
      play(2, 0, 2, 'WHITE'),
      play(3, 1, 0, 'BLACK'),
      play(4, 1, 3, 'WHITE'),
      play(5, 2, 1, 'BLACK'),
      play(6, 2, 2, 'WHITE'),
      play(7, 1, 1, 'WHITE'),
    ]).history;

    // 분기 1수: 흑이 (1,2) 에 두어 백 (1,1) 을 따낸다
    const line = SequenceLine.branch(base, 7, [play(1, 1, 2, 'BLACK')], 1);

    expect(line.board.get({ y: 1, x: 1 })).toBe(Stone.EMPTY);
    // 백이 곧바로 (1,1) 을 되따내려 하면 패 위반이다
    expect(line.play({ y: 1, x: 1 }, 'white-user')).toBeNull();
    // 다른 자리는 문제없이 둘 수 있다
    expect(line.play({ y: 8, x: 8 }, 'white-user')).not.toBeNull();
  });

  it('원본 구간의 돌이 있는 자리는 둘 수 없다', () => {
    const line = SequenceLine.branch(baseHistory(), 3, []);

    expect(line.play({ y: 3, x: 3 }, 'bob')).toBeNull();
  });

  it('branchIndex 가 원본 길이를 넘어가도 마지막 반상 위에 선다', () => {
    const line = SequenceLine.branch(baseHistory(), 99, []);

    expect(line.board.get({ y: 3, x: 15 })).toBe(Stone.BLACK);
  });

  it('원본이 비어 있어도 초기 반상 위에서 흑이 먼저 둔다', () => {
    const line = SequenceLine.branch(SequenceHistory.fromInitialBoard(new Board(9)), 0, []);

    expect(line.currentTurn).toBe(Stone.BLACK);
    expect(line.play({ y: 4, x: 4 }, 'alice')).not.toBeNull();
  });
});
