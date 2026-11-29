import {
  Board,
  Coordinate,
  Move,
  Ruleset,
  SequenceHistory,
  Stone,
  oppositeStoneColor,
  playMove,
  type StoneColor,
} from '@dodagames/go';

import { classifyArrival, type BoardOp, type PlayPayload } from '@/features/rooms/board/op-types';
import { actorsUpTo, replayLine, type LineReplay } from '@/features/rooms/sequence/replay';

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/** 착수의 낙관적 결과. `line` 을 먼저 보여 주고 나머지로 서버에 커밋한다 */
export type LinePlay = {
  /** 착수가 반영된 수순. 중간 착수였다면 뒤 수순은 잘려 있다 */
  line: SequenceLine;
  /** `play_main_move` · `play_variation_move` 의 OCC 토큰 — 착수 시점의 재생 위치 */
  expectedIndex: number;
  /** RPC 에 그대로 넘기는 payload */
  payload: PlayPayload;
  /** 따낸 돌 수. 착수음 선택용 */
  captured: number;
};

/**
 * broadcast 로 받은 op 을 어떻게 처리할지. 판정 규칙은 `classifyArrival` 과 같다.
 *
 * - `apply` · `truncate` : 로컬에서 재현했다. `line` 으로 갈아 끼우면 된다
 * - `duplicate`          : 이미 반영한 수. 무시한다
 * - `resync`             : 사이가 비었다. 서버에서 다시 읽어야 한다
 */
export type LineArrival = { kind: 'apply' | 'truncate'; line: SequenceLine } | { kind: 'duplicate' | 'resync' };

/**
 * 하나의 수순 — 원 국면(메인 수순)과 분기 국면(참고도)이 함께 쓰는 값 객체.
 *
 * 둘의 차이는 **앞쪽 반상 이력과 시작 차례뿐**이다. 원 국면은 앞쪽 이력이 [초기 반상] 하나이고
 * 시작 차례가 흑이며, 분기 국면은 원본 분기점까지의 반상들 위에 서고 시작 차례는 분기점의 차례를 잇는다.
 *
 * 서버(`board_ops` · `variation_ops` 와 `rooms` 의 재생 위치)가 진실이지만, 그 위에서 일어나는 판정은 전부 여기서 한다:
 * 낙관적 착수와 절단, OCC 토큰 산출, broadcast 도착 판정, 재생 위치 클램프. Provider 는 이 결과를 실어 나르기만 한다.
 *
 * 불변 값 객체다. 모든 전이는 새 인스턴스를 돌려주므로 "실패 시 롤백"은 이전 인스턴스를 다시 쓰는 것으로 끝난다.
 * 세션 id 는 알지 못한다 — 어느 세션의 로그인지는 IO 쪽 관심사다.
 */
export class SequenceLine {
  /** op 로그. seq 오름차순 */
  readonly ops: readonly BoardOp[];

  /** 앞쪽 반상 이력. 비어 있지 않다. 마지막 반상이 이 수순이 딛고 선 반상이다 */
  private readonly prior: readonly Board[];
  /** 이 수순이 비어 있을 때의 차례 */
  private readonly startTurn: StoneColor;
  /** 서버가 준 그대로의 재생 위치. 로그보다 앞설 수 있으므로 읽을 때 `viewIndex` 로 클램프한다 */
  private readonly rawViewIndex: number;

  private replayCache: LineReplay | null;
  private visibleCache: SequenceHistory | null = null;
  private actorsCache: ReadonlyMap<string, string> | null = null;

  private constructor(
    prior: readonly Board[],
    startTurn: StoneColor,
    ops: readonly BoardOp[],
    rawViewIndex: number,
    replayed: LineReplay | null,
  ) {
    this.prior = prior;
    this.startTurn = startTurn;
    this.ops = ops;
    this.rawViewIndex = rawViewIndex;
    this.replayCache = replayed;
  }

  /**
   * 원 국면. 초기 반상이 빈 판이 아닐 수도 있지만(치석 · SGF) 첫 차례는 흑이다.
   */
  static main(initialBoard: Board, ops: readonly BoardOp[] = [], viewIndex = 0): SequenceLine {
    return new SequenceLine([initialBoard], Stone.BLACK, ops, viewIndex, null);
  }

  /**
   * 분기 국면. `branchIndex` 는 분기 기준점(= 진입 시점의 `rooms.view_index`)이다. 참고도가 살아 있는 동안
   * 원본 재생 위치가 잠기므로(`guard_room_columns`) 이 값은 세션 내내 고정이고, 그래서 별도 컬럼 없이
   * `view_index` 하나로 분기점을 특정할 수 있다.
   *
   * 시작 차례는 분기점 직전 착수의 반대 색이다. 직전 착수가 없으면 흑.
   */
  static branch(base: SequenceHistory, branchIndex: number, ops: readonly BoardOp[] = [], viewIndex = 0): SequenceLine {
    const sliced = base.boards.slice(0, branchIndex + 1);
    const prior = sliced.length > 0 ? sliced : [base.initialBoard];
    const previous = base.moves[branchIndex - 1];
    const startTurn = previous ? oppositeStoneColor(previous.stone) : Stone.BLACK;

    return new SequenceLine(prior, startTurn, ops, viewIndex, null);
  }

  /** 재생은 비싸다. 처음 읽을 때 한 번만 하고, 로그가 같은 인스턴스끼리는 결과를 나눠 쓴다 */
  private get replayed(): LineReplay {
    this.replayCache ??= replayLine(this.prior, this.startTurn, this.ops);

    return this.replayCache;
  }

  // ── 읽기 ─────────────────────────────────────────────

  /** 이 수순 전체. 규칙 위반 op 은 빠져 있다 */
  get history(): SequenceHistory {
    return this.replayed.history;
  }

  get totalMoves(): number {
    return this.history.moves.length;
  }

  /** 규칙 위반이라 버린 op 의 seq. 비어 있는 게 정상이다 */
  get rejected(): readonly number[] {
    return this.replayed.rejected;
  }

  /** 마지막으로 반영한 op 의 seq. 로그가 비었으면 0 */
  get lastSeq(): number {
    return this.ops[this.ops.length - 1]?.seq ?? 0;
  }

  /** 방 전원이 공유하는 재생 위치. 로그 길이 안으로 클램프된다 */
  get viewIndex(): number {
    return clamp(this.rawViewIndex, this.totalMoves);
  }

  /** 현재 재생 위치의 반상 */
  get board(): Board {
    return this.history.boards[this.viewIndex] ?? this.history.initialBoard;
  }

  /** 현재 위치의 마지막 착수. 반상에 ▲ 표시용 */
  get currentMove(): Move | null {
    return this.history.moves[this.viewIndex - 1] ?? null;
  }

  /** 현재 위치까지 잘라낸 수순 — CanvasBoard 에 넘기면 돌 번호가 1부터 매겨진다 */
  get visible(): SequenceHistory {
    this.visibleCache ??= this.history.slice(0, this.viewIndex + 1);

    return this.visibleCache;
  }

  /** 현재 재생 위치에서 둘 차례. 되감으면 그 시점의 차례로 돌아간다 */
  get currentTurn(): StoneColor {
    const previous = this.history.moves[this.viewIndex - 1];

    return previous ? oppositeStoneColor(previous.stone) : this.replayed.startTurn;
  }

  /** 현재 위치까지 놓인 돌의 착수자. `coordKey` → actorId. 되감으면 그 뒤는 빠진다 */
  get actors(): ReadonlyMap<string, string> {
    this.actorsCache ??= actorsUpTo(this.history, this.replayed.moveActors, this.viewIndex);

    return this.actorsCache;
  }

  /** 현재 위치 뒤에 남은 수의 개수. 중간 착수 시 절단 확인창이 지울 수의 개수다 */
  get movesAhead(): number {
    return this.totalMoves - this.viewIndex;
  }

  // ── 전이 ─────────────────────────────────────────────

  /** 로그를 통째로 바꾼다. 서버에서 다시 읽었을 때 */
  withOps(ops: readonly BoardOp[]): SequenceLine {
    return new SequenceLine(this.prior, this.startTurn, ops, this.rawViewIndex, null);
  }

  /** 재생 위치만 바꾼다. 재생 결과는 그대로 물려받는다 */
  withViewIndex(viewIndex: number): SequenceLine {
    return new SequenceLine(this.prior, this.startTurn, this.ops, viewIndex, this.replayCache);
  }

  /** 재생 위치 이동. 범위를 벗어나면 클램프하고, 제자리면 `null` — 서버에 보낼 게 없다 */
  moveTo(index: number): SequenceLine | null {
    const next = clamp(index, this.totalMoves);

    return next === this.viewIndex ? null : this.withViewIndex(next);
  }

  /**
   * broadcast 로 받은 op 을 이어붙인다.
   *
   * 절단을 동반한 착수는 seq 가 뒤로 돌아온다 — 그 seq 이후를 버리고 이어붙이면 서버와 같아진다.
   * 재생 위치는 건드리지 않는다. 그건 `rooms` 이벤트로 따로 온다.
   */
  receive(op: BoardOp, truncated: number): LineArrival {
    const kind = classifyArrival(op.seq, truncated, this.lastSeq);

    if (kind === 'duplicate' || kind === 'resync') return { kind };

    return { kind, line: this.withOps([...this.ops.filter((row) => row.seq < op.seq), op]) };
  }

  /**
   * 현재 재생 위치에 낙관적으로 둔다. 둘 수 없는 자리(착수금지 · 패 · 이미 돌이 있음)면 `null`.
   *
   * 중간에서 두면 뒤 수순이 잘린다 — 서버(`play_main_move` · `play_variation_move`)가 하는 절단을 그대로 앞당겨 재현한 것이다.
   * 패는 앞쪽 구간까지 거슬러 봐야 하므로 앞쪽 반상 이력을 이어 붙여 검증한다.
   */
  play(coord: Coordinate, actorId: string): LinePlay | null {
    const expectedIndex = this.viewIndex;
    const stone = this.currentTurn;
    const { boardHistory, priorLength } = this.replayed;

    const result = playMove(
      Ruleset.STANDARD,
      boardHistory.slice(0, priorLength + expectedIndex),
      Move.at(coord, stone),
    );

    if (!result.ok) return null;

    const payload: PlayPayload = { y: coord.y, x: coord.x, stone };
    const ops = [
      ...this.ops.filter((row) => row.seq <= expectedIndex),
      { seq: expectedIndex + 1, actorId, kind: 'play' as const, payload },
    ];

    return {
      line: new SequenceLine(this.prior, this.startTurn, ops, expectedIndex + 1, null),
      expectedIndex,
      payload,
      captured: result.captured.length,
    };
  }
}
