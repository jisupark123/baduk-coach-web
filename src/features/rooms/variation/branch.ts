import {
  Board,
  Coordinate,
  Move,
  SequenceHistory,
  oppositeStoneColor,
  standardRuleProcessor,
  type StoneColor,
} from '@dodagames/go';

import { classifyArrival, type BoardOp, type PlayPayload } from '@/features/rooms/board/op-types';
import { actorsUpTo, replayVariation, type VariationReplay } from '@/features/rooms/variation/replay';

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** 분기 착수의 낙관적 결과. `branch` 를 먼저 보여 주고 나머지로 서버에 커밋한다 */
export type BranchPlay = {
  /** 착수가 반영된 분기. 중간 착수였다면 뒤 수순은 잘려 있다 */
  branch: VariationBranch;
  /** `play_variation_move` 의 OCC 토큰 — 착수 시점의 분기 재생 위치 */
  expectedIndex: number;
  /** `play_variation_move` 에 그대로 넘기는 payload */
  payload: PlayPayload;
  /** 따낸 돌 수. 착수음 선택용 */
  captured: number;
};

/**
 * broadcast 로 받은 분기 op 을 어떻게 처리할지. 판정 규칙은 메인 수순(`classifyArrival`)과 같다.
 *
 * - `apply` · `truncate` : 로컬에서 재현했다. `branch` 로 갈아 끼우면 된다
 * - `duplicate`          : 이미 반영한 수. 무시한다
 * - `resync`             : 사이가 비었다. 서버에서 분기를 다시 읽어야 한다
 */
export type BranchArrival = { kind: 'apply' | 'truncate'; branch: VariationBranch } | { kind: 'duplicate' | 'resync' };

/**
 * 참고도(놓아보기) 분기 — 원본 수순의 `branchIndex` 지점에서 갈라진 op 로그와 방 전원이 공유하는 재생 위치.
 *
 * 서버(`variation_ops` · `rooms.variation_view_index`)가 진실이지만, 그 위에서 일어나는 판정은 전부 여기서 한다:
 * 낙관적 착수와 절단, OCC 토큰 산출, broadcast 도착 판정, 재생 위치 클램프. Provider 는 이 결과를 실어 나르기만 한다.
 *
 * 불변 값 객체다. 모든 전이는 새 인스턴스를 돌려주므로 "실패 시 롤백"은 이전 인스턴스를 다시 쓰는 것으로 끝난다.
 * 세션 id 는 알지 못한다 — 어느 세션의 로그인지는 IO 쪽 관심사다.
 */
export class VariationBranch {
  /** 원본 수순. 읽기만 한다 */
  readonly base: SequenceHistory;
  /** 분기 기준점 — 진입 시점의 `rooms.view_index`. 참고도가 살아 있는 동안 잠긴다 */
  readonly branchIndex: number;
  /** 분기 op 로그. seq 오름차순 */
  readonly ops: readonly BoardOp[];
  /** 서버가 준 그대로의 재생 위치. 로그보다 앞설 수 있으므로 읽을 때 `viewIndex` 로 클램프한다 */
  private readonly rawViewIndex: number;

  private replayCache: VariationReplay | null;
  private visibleCache: SequenceHistory | null = null;
  private actorsCache: ReadonlyMap<string, string> | null = null;

  private constructor(
    base: SequenceHistory,
    branchIndex: number,
    ops: readonly BoardOp[],
    rawViewIndex: number,
    replayed: VariationReplay | null,
  ) {
    this.base = base;
    this.branchIndex = branchIndex;
    this.ops = ops;
    this.rawViewIndex = rawViewIndex;
    this.replayCache = replayed;
  }

  static open(
    base: SequenceHistory,
    branchIndex: number,
    ops: readonly BoardOp[] = [],
    viewIndex = 0,
  ): VariationBranch {
    return new VariationBranch(base, branchIndex, ops, viewIndex, null);
  }

  /** 재생은 비싸다. 처음 읽을 때 한 번만 하고, 로그가 같은 인스턴스끼리는 결과를 나눠 쓴다 */
  private get replayed(): VariationReplay {
    this.replayCache ??= replayVariation(this.base, this.branchIndex, this.ops);

    return this.replayCache;
  }

  // ── 읽기 ─────────────────────────────────────────────

  /** 분기 수순 전체. 규칙 위반 op 은 빠져 있다 */
  get variation(): SequenceHistory {
    return this.replayed.variation;
  }

  get totalMoves(): number {
    return this.variation.moveHistory.length;
  }

  /** 규칙 위반이라 버린 op 의 seq. 비어 있는 게 정상이다 */
  get rejected(): readonly number[] {
    return this.replayed.rejected;
  }

  /** 마지막으로 반영한 op 의 seq. 로그가 비었으면 0 */
  get lastSeq(): number {
    return this.ops[this.ops.length - 1]?.seq ?? 0;
  }

  /** 방 전원이 공유하는 분기 재생 위치. 로그 길이 안으로 클램프된다 */
  get viewIndex(): number {
    return clamp(this.rawViewIndex, this.totalMoves);
  }

  /** 현재 재생 위치의 반상 */
  get board(): Board {
    return this.variation.boardHistory[this.viewIndex] ?? this.variation.initialBoard;
  }

  /** 현재 위치까지 잘라낸 분기 수순 — CanvasBoard 에 넘기면 돌 번호가 1부터 매겨진다 */
  get visibleVariation(): SequenceHistory {
    this.visibleCache ??= this.variation.slice(0, this.viewIndex + 1);

    return this.visibleCache;
  }

  /** 현재 재생 위치에서 둘 차례. 되감으면 그 시점의 차례로 돌아간다 */
  get currentTurn(): StoneColor {
    const previous = this.variation.moveHistory[this.viewIndex - 1];

    return previous ? oppositeStoneColor(previous.stone) : this.replayed.branchTurn;
  }

  /** 현재 위치까지 놓인 분기 돌의 착수자. `coordKey` → actorId. 되감으면 그 뒤는 빠진다 */
  get actors(): ReadonlyMap<string, string> {
    this.actorsCache ??= actorsUpTo(this.variation, this.replayed.moveActors, this.viewIndex);

    return this.actorsCache;
  }

  // ── 전이 ─────────────────────────────────────────────

  /** 로그를 통째로 바꾼다. 서버에서 다시 읽었을 때 */
  withOps(ops: readonly BoardOp[]): VariationBranch {
    return new VariationBranch(this.base, this.branchIndex, ops, this.rawViewIndex, null);
  }

  /** 재생 위치만 바꾼다. 재생 결과는 그대로 물려받는다 */
  withViewIndex(viewIndex: number): VariationBranch {
    return new VariationBranch(this.base, this.branchIndex, this.ops, viewIndex, this.replayCache);
  }

  /** 재생 위치 이동. 범위를 벗어나면 클램프하고, 제자리면 `null` — 서버에 보낼 게 없다 */
  moveTo(index: number): VariationBranch | null {
    const next = clamp(index, this.totalMoves);

    return next === this.viewIndex ? null : this.withViewIndex(next);
  }

  /**
   * broadcast 로 받은 op 을 이어붙인다.
   *
   * 절단을 동반한 착수는 seq 가 뒤로 돌아온다 — 그 seq 이후를 버리고 이어붙이면 서버와 같아진다.
   * 재생 위치는 건드리지 않는다. 그건 `rooms` 이벤트로 따로 온다.
   */
  receive(op: BoardOp, truncated: number): BranchArrival {
    const kind = classifyArrival(op.seq, truncated, this.lastSeq);

    if (kind === 'duplicate' || kind === 'resync') return { kind };

    return { kind, branch: this.withOps([...this.ops.filter((row) => row.seq < op.seq), op]) };
  }

  /**
   * 현재 재생 위치에 낙관적으로 둔다. 둘 수 없는 자리(착수금지 · 패 · 이미 돌이 있음)면 `null`.
   *
   * 중간에서 두면 뒤 분기가 잘린다 — 서버(`play_variation_move`)가 하는 절단을 그대로 앞당겨 재현한 것이다.
   * 패는 원본 구간까지 거슬러 봐야 하므로 분기 앞의 원본 반상 이력을 이어 붙여 검증한다.
   */
  play(coord: Coordinate, actorId: string): BranchPlay | null {
    const expectedIndex = this.viewIndex;
    const stone = this.currentTurn;
    const { board } = this;
    const { boardHistory, priorLength } = this.replayed;

    const nextBoard = standardRuleProcessor.validateMoveAndUpdate(
      board,
      new Move(coord, stone),
      boardHistory.slice(0, priorLength + expectedIndex),
    );

    if (!nextBoard) return null;

    const payload: PlayPayload = { y: coord.y, x: coord.x, stone };
    const ops = [
      ...this.ops.filter((row) => row.seq <= expectedIndex),
      { seq: expectedIndex + 1, actorId, kind: 'play' as const, payload },
    ];
    const opponent = oppositeStoneColor(stone);

    return {
      branch: new VariationBranch(this.base, this.branchIndex, ops, expectedIndex + 1, null),
      expectedIndex,
      payload,
      captured: board.countStones(opponent) - nextBoard.countStones(opponent),
    };
  }
}
