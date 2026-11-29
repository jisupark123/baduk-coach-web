import { Board, Coordinate, SequenceHistory, Stone } from '@dodagames/go';
import { describe, expect, it } from 'vitest';

import type { BoardOp } from '@/features/rooms/board/op-types';
import { replay } from '@/features/rooms/board/ops';
import { VariationBranch } from '@/features/rooms/variation/branch';
import { coordKey } from '@/features/rooms/variation/replay';

const play = (seq: number, y: number, x: number, stone: 'BLACK' | 'WHITE', actorId = 'u1'): BoardOp => ({
  seq,
  actorId,
  kind: 'play',
  payload: { y, x, stone },
});

/** 원본 수순 — 흑 (3,3) · 백 (15,15) · 흑 (3,15) */
const baseHistory = (): SequenceHistory =>
  replay(new Board(19), [play(1, 3, 3, 'BLACK'), play(2, 15, 15, 'WHITE'), play(3, 3, 15, 'BLACK')]).history;

describe('VariationBranch.open · 읽기', () => {
  it('빈 로그로 열면 분기 기준점의 반상 위에 선다', () => {
    const base = baseHistory();
    const branch = VariationBranch.open(base, 2, []);

    expect(branch.totalMoves).toBe(0);
    expect(branch.viewIndex).toBe(0);
    expect(branch.board.get(3, 3)).toBe(Stone.BLACK);
    expect(branch.board.get(15, 15)).toBe(Stone.WHITE);
    expect(branch.board.get(3, 15)).toBe(Stone.EMPTY);
  });

  it('currentTurn 은 원본 분기점의 차례를 잇는다', () => {
    const base = baseHistory();

    // 3수(흑)까지 뒀으니 다음은 백
    expect(VariationBranch.open(base, 3, []).currentTurn).toBe(Stone.WHITE);
    // 2수(백)까지만 본 시점에서 갈라지면 다음은 흑
    expect(VariationBranch.open(base, 2, []).currentTurn).toBe(Stone.BLACK);
  });

  it('viewIndex 는 로그 길이로 클램프된다', () => {
    const base = baseHistory();
    const ops = [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')];

    expect(VariationBranch.open(base, 3, ops, 99).viewIndex).toBe(2);
    expect(VariationBranch.open(base, 3, ops, -5).viewIndex).toBe(0);
  });

  it('visibleVariation 은 viewIndex 까지만 담고, 같은 인스턴스에서는 같은 참조를 준다', () => {
    const base = baseHistory();
    const ops = [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')];
    const branch = VariationBranch.open(base, 3, ops, 1);

    expect(branch.visibleVariation.moveHistory).toHaveLength(1);
    expect(branch.visibleVariation).toBe(branch.visibleVariation);
  });

  it('actors 는 같은 인스턴스에서 같은 참조를 주고, 되감으면 그 뒤 착수자가 빠진다', () => {
    const base = baseHistory();
    const ops = [play(1, 9, 9, 'WHITE', 'alice'), play(2, 9, 10, 'BLACK', 'bob')];
    const branch = VariationBranch.open(base, 3, ops, 2);

    expect(branch.actors).toBe(branch.actors);
    expect(branch.actors).toEqual(
      new Map([
        [coordKey(9, 9), 'alice'],
        [coordKey(9, 10), 'bob'],
      ]),
    );

    const rewound = branch.withViewIndex(1);

    expect(rewound.actors).toEqual(new Map([[coordKey(9, 9), 'alice']]));
  });

  it('currentTurn 은 되감은 위치를 따른다', () => {
    const base = baseHistory();
    const ops = [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')];
    const branch = VariationBranch.open(base, 3, ops, 2);

    expect(branch.withViewIndex(1).currentTurn).toBe(Stone.BLACK);
    expect(branch.withViewIndex(2).currentTurn).toBe(Stone.WHITE);
    // 되감아 분기점까지 돌아가면 분기 시작 차례로 돌아간다
    expect(branch.withViewIndex(0).currentTurn).toBe(Stone.WHITE);
  });

  it('lastSeq 는 로그의 마지막 seq 다 — 빈 로그면 0', () => {
    const base = baseHistory();

    expect(VariationBranch.open(base, 3, []).lastSeq).toBe(0);
    expect(
      VariationBranch.open(base, 3, [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK'), play(3, 9, 11, 'WHITE')]).lastSeq,
    ).toBe(3);
  });

  it('규칙 위반으로 버려진 op 이라도 lastSeq 는 그 seq 그대로다', () => {
    const base = SequenceHistory.fromInitialBoard(new Board(9));
    // (0,0) 은 이미 흑이 차지해서 두 번째 op 은 버려진다
    const branch = VariationBranch.open(base, 0, [play(1, 0, 0, 'BLACK'), play(2, 0, 0, 'WHITE')]);

    expect(branch.rejected).toEqual([2]);
    expect(branch.lastSeq).toBe(2);
  });
});

describe('VariationBranch#moveTo', () => {
  const base = baseHistory();
  const ops = [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')];

  it('제자리면 null', () => {
    const branch = VariationBranch.open(base, 3, ops, 0);

    expect(branch.moveTo(0)).toBeNull();
  });

  it('범위를 넘기면 클램프되어 totalMoves 로 이동한다', () => {
    const branch = VariationBranch.open(base, 3, ops, 0);
    const moved = branch.moveTo(99);

    expect(moved?.viewIndex).toBe(2);
  });

  it('클램프 결과가 현재와 같으면 null', () => {
    const branch = VariationBranch.open(base, 3, ops, 2);

    expect(branch.moveTo(99)).toBeNull();
    expect(branch.moveTo(-5)).not.toBeNull();
  });

  it('원본 인스턴스는 바뀌지 않는다', () => {
    const branch = VariationBranch.open(base, 3, ops, 0);

    branch.moveTo(2);

    expect(branch.viewIndex).toBe(0);
  });
});

describe('VariationBranch#withViewIndex · withOps 캐시 공유', () => {
  it('withViewIndex 는 재생 결과(variation)를 그대로 물려받는다', () => {
    const base = baseHistory();
    const ops = [play(1, 9, 9, 'WHITE'), play(2, 9, 10, 'BLACK')];
    const branch = VariationBranch.open(base, 3, ops, 0);

    void branch.variation; // 재생 캐시를 미리 채워 둔다

    expect(branch.withViewIndex(1).variation).toBe(branch.variation);
  });

  it('withOps 는 새로 재생한다', () => {
    const base = baseHistory();
    const ops = [play(1, 9, 9, 'WHITE')];
    const branch = VariationBranch.open(base, 3, ops, 0);

    void branch.variation;

    const changed = branch.withOps([...ops, play(2, 9, 10, 'BLACK')]);

    expect(changed.variation).not.toBe(branch.variation);
  });
});

describe('VariationBranch#receive', () => {
  const base = SequenceHistory.fromInitialBoard(new Board(9));
  const ops = [play(1, 0, 0, 'BLACK'), play(2, 1, 1, 'WHITE'), play(3, 2, 2, 'BLACK')];

  it('다음 seq 는 apply', () => {
    const branch = VariationBranch.open(base, 0, ops.slice(0, 2), 2);
    const arrival = branch.receive(ops[2]!, 0);

    expect(arrival.kind).toBe('apply');
    if (arrival.kind !== 'apply') throw new Error('unreachable');
    expect(arrival.branch.ops).toHaveLength(3);
  });

  it('이미 반영한 seq 는 duplicate', () => {
    const branch = VariationBranch.open(base, 0, ops, 3);

    expect(branch.receive(ops[1]!, 0).kind).toBe('duplicate');
  });

  it('seq 가 두 칸 뛰면 resync', () => {
    const branch = VariationBranch.open(base, 0, ops.slice(0, 1), 1);

    expect(branch.receive(ops[2]!, 0).kind).toBe('resync');
  });

  it('truncated > 0 이고 seq 가 뒤로 오면 truncate — 그 seq 이상을 버리고 이어붙인다', () => {
    const branch = VariationBranch.open(base, 0, ops, 3);
    const replacement = play(2, 3, 3, 'WHITE', 'carol');
    const arrival = branch.receive(replacement, 2);

    expect(arrival.kind).toBe('truncate');
    if (arrival.kind !== 'truncate') throw new Error('unreachable');
    expect(arrival.branch.ops.map((op) => op.seq)).toEqual([1, 2]);
  });

  it('receive 는 rawViewIndex 를 바꾸지 않는다 — 클램프로 줄어들 수는 있다', () => {
    const branch = VariationBranch.open(base, 0, ops, 3);
    const replacement = play(2, 3, 3, 'WHITE', 'carol');
    const arrival = branch.receive(replacement, 2);

    if (arrival.kind !== 'truncate') throw new Error('unreachable');
    expect(arrival.branch.totalMoves).toBe(2);
    expect(arrival.branch.viewIndex).toBe(2);
  });
});

describe('VariationBranch#play', () => {
  it('마지막 수에서 두면 뒤에 이어붙고 재생 위치가 따라간다', () => {
    const base = SequenceHistory.fromInitialBoard(new Board(9));
    const branch = VariationBranch.open(base, 0, [], 0);
    const result = branch.play(new Coordinate(3, 3), 'alice')!;

    expect(result).not.toBeNull();
    expect(result.expectedIndex).toBe(0);
    expect(result.payload).toEqual({ y: 3, x: 3, stone: Stone.BLACK });
    expect(result.branch.ops.at(-1)).toEqual({ seq: 1, actorId: 'alice', kind: 'play', payload: result.payload });
    expect(result.branch.viewIndex).toBe(1);
    expect(result.branch.board.get(3, 3)).toBe(Stone.BLACK);
    expect(result.branch.actors.get(coordKey(3, 3))).toBe('alice');
  });

  it('중간에서 두면 뒤 분기가 잘린다', () => {
    const base = SequenceHistory.fromInitialBoard(new Board(9));
    const ops = [play(1, 0, 0, 'BLACK'), play(2, 1, 1, 'WHITE'), play(3, 2, 2, 'BLACK')];
    const branch = VariationBranch.open(base, 0, ops, 1);
    const result = branch.play(new Coordinate(5, 5), 'bob')!;

    expect(result).not.toBeNull();
    expect(result.branch.ops.map((op) => op.seq)).toEqual([1, 2]);
    expect(result.branch.totalMoves).toBe(2);
  });

  it('이미 돌이 있는 자리는 null, 원본 인스턴스는 불변이다', () => {
    const base = SequenceHistory.fromInitialBoard(new Board(9));
    const branch = VariationBranch.open(base, 0, [play(1, 3, 3, 'BLACK')], 1);

    expect(branch.play(new Coordinate(3, 3), 'bob')).toBeNull();
    expect(branch.totalMoves).toBe(1);
    expect(branch.viewIndex).toBe(1);
  });

  it('패 되따냄은 null — 패 판정이 원본 구간까지 거슬러 본다', () => {
    // 원본 7수: 흑백이 패 모양을 만들고 마지막에 백이 (1,1) 에 선다
    const base = replay(new Board(9), [
      play(1, 0, 1, 'BLACK'),
      play(2, 0, 2, 'WHITE'),
      play(3, 1, 0, 'BLACK'),
      play(4, 1, 3, 'WHITE'),
      play(5, 2, 1, 'BLACK'),
      play(6, 2, 2, 'WHITE'),
      play(7, 1, 1, 'WHITE'),
    ]).history;

    // 분기 1수: 흑이 (1,2) 에 두어 백 (1,1) 을 따낸다
    const branch = VariationBranch.open(base, 7, [play(1, 1, 2, 'BLACK')], 1);

    expect(branch.board.get(1, 1)).toBe(Stone.EMPTY);
    // 백이 곧바로 (1,1) 을 되따내려 하면 패 위반이다
    expect(branch.play(new Coordinate(1, 1), 'white-user')).toBeNull();
    // 다른 자리는 문제없이 둘 수 있다
    expect(branch.play(new Coordinate(8, 8), 'white-user')).not.toBeNull();
  });

  it('captured 는 따낸 돌 수다', () => {
    const base = SequenceHistory.fromInitialBoard(new Board(9));

    const noCapture = VariationBranch.open(base, 0, [], 0).play(new Coordinate(4, 4), 'alice')!;

    expect(noCapture.captured).toBe(0);

    // 흑 (0,1) · 백 (0,0) 으로 만든 뒤 흑이 (1,0) 을 두면 백 한 점을 따낸다
    const withCapture = VariationBranch.open(base, 0, [play(1, 0, 1, 'BLACK'), play(2, 0, 0, 'WHITE')], 2).play(
      new Coordinate(1, 0),
      'alice',
    )!;

    expect(withCapture.captured).toBe(1);
  });

  it('실패를 가정한 롤백은 이전 인스턴스를 그대로 쓰는 것으로 끝난다', () => {
    const base = SequenceHistory.fromInitialBoard(new Board(9));
    const branch = VariationBranch.open(base, 0, [], 0);

    branch.play(new Coordinate(4, 4), 'alice');

    // 서버 실패를 가정 — branch(이전 인스턴스)를 그대로 쓰면 착수 전과 같다
    expect(branch.ops).toHaveLength(0);
    expect(branch.viewIndex).toBe(0);
  });

  it('OCC — 같은 분기에서 동시에 둔 두 결과는 같은 expectedIndex 를 갖는다', () => {
    const base = SequenceHistory.fromInitialBoard(new Board(9));
    const branch = VariationBranch.open(base, 0, [], 0);

    const aliceResult = branch.play(new Coordinate(4, 4), 'alice')!;
    const bobResult = branch.play(new Coordinate(4, 5), 'bob')!;

    expect(aliceResult.expectedIndex).toBe(bobResult.expectedIndex);

    // 서버가 alice 의 결과를 진실로 채택했다고 가정 — bob 은 그 분기를 받아 다시 둔다
    const bobRetry = aliceResult.branch.play(new Coordinate(4, 5), 'bob')!;

    expect(bobRetry.expectedIndex).toBe(aliceResult.expectedIndex + 1);
  });
});
