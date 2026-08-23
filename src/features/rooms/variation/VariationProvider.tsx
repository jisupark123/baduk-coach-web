'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Board,
  Coordinate,
  Move,
  SequenceHistory,
  oppositeStoneColor,
  standardRuleProcessor,
  useSound,
  type StoneColor,
} from '@dodagames/go';
import { toast } from 'sonner';

import { useBoard } from '@/features/rooms/board/BoardProvider';
import { classifyArrival, parseBoardOp, type BoardOp } from '@/features/rooms/board/op-types';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { actorsUpTo, replayVariation } from '@/features/rooms/variation/replay';
import { getSupabase } from '@/shared/lib/supabase/client';

/** `play_variation_move` 가 쏘는 `variation_op` broadcast 페이로드. SQL 과 키 이름이 일치해야 한다 */
type VariationOpBroadcast = {
  session_id: string;
  seq: number;
  actor_id: string;
  kind: string;
  payload: unknown;
  truncated: number;
};

/** 분기가 없을 때의 op 목록. 참조를 고정해야 재생 useMemo 가 헛돌지 않는다 */
const EMPTY_OPS: BoardOp[] = [];

/** 분기 op 은 세션 꼬리표와 한 덩어리로 든다. 따로 두면 "새 세션 + 이전 세션 op" 인 한 프레임이 생긴다 */
type LoadedOps = { session: string | null; ops: BoardOp[] };

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

type VariationValue = {
  /** 방이 참고도 모드인가 */
  isActive: boolean;
  /** 참고도를 연 사람. 배너 표시용 */
  startedBy: string | null;

  /** 현재 재생 위치의 분기 반상 */
  board: Board;
  /** 현재 위치까지 잘라낸 분기 수순 — 돌 중앙 번호가 여기서 1부터 매겨진다 */
  visibleVariation: SequenceHistory;
  /** 참고도에서 둘 차례인 색 */
  currentTurn: StoneColor;
  /** 방 전원이 공유하는 분기 재생 위치 */
  viewIndex: number;
  /** 분기 전체 수 */
  totalMoves: number;
  /** 현재 위치까지 놓인 분기 돌의 착수자 색. `'y,x'` → hex */
  ringColors: ReadonlyMap<string, string>;

  /** 분기 착수. 참고도에서는 착수 토글과 무관하게 판 클릭이 항상 여기로 온다 */
  play: (coord: Coordinate) => void;
  /** 분기 수순 이동. 방 전원의 화면이 같이 움직인다 */
  moveTo: (index: number) => void;
  enter: () => void;
  exit: () => void;
  /** 진입 · 이탈 요청이 오가는 중 */
  isPending: boolean;
};

const VariationContext = createContext<VariationValue | null>(null);

/**
 * 참고도(놓아보기) 세션. 방 전원이 같은 분기와 같은 재생 위치를 공유하고, 나가면 통째로 사라진다.
 *
 * 메인 수순(`BoardProvider`)과 나눠 둔 이유는 `variation_ops` 를 따로 둔 이유와 같다 —
 * 수명과 번호 체계가 다르다. 여기는 원본 수순을 **읽기만** 하고 건드리지 않는다.
 */
export function VariationProvider({ members, children }: { members: RoomMemberWithProfile[]; children: ReactNode }) {
  const { channel, meId, resyncToken } = useRoomChannel();
  const { roomId, room, canPlay, patchRoom, syncRoom } = useRoomState();
  const { history, viewIndex: branchIndex } = useBoard();
  const { playStone } = useSound();

  const [loaded, setLoaded] = useState<LoadedOps>({ session: null, ops: EMPTY_OPS });
  const [isPending, setPending] = useState(false);

  const sessionId = room.variationSessionId;
  const isActive = sessionId !== null;

  // 채널 콜백이 최신 분기를 봐야 한다. state 만 쓰면 구독 시점의 낡은 배열을 붙잡는다
  const loadedRef = useRef(loaded);

  const commitOps = useCallback((session: string, next: BoardOp[]) => {
    const value: LoadedOps = { session, ops: next };

    loadedRef.current = value;
    setLoaded(value);
  }, []);

  /** 지금 세션의 op 만 꺼낸다. 세션이 닫혔거나 아직 못 읽었으면 분기는 없는 것과 같다 */
  const opsOf = useCallback(
    (source: LoadedOps, session: string | null) =>
      session !== null && source.session === session ? source.ops : EMPTY_OPS,
    [],
  );

  const ops = opsOf(loaded, sessionId);

  /** 서버가 진실이다. 열려 있는 세션의 분기를 통째로 다시 읽는다 */
  const fetchOps = useCallback(
    async (session: string) => {
      const { data } = await getSupabase()
        .from('variation_ops')
        .select('seq, actor_id, kind, payload')
        .eq('room_id', roomId)
        .eq('session_id', session)
        .order('seq', { ascending: true });

      return data?.map(parseBoardOp).filter((op): op is BoardOp => op !== null) ?? [];
    },
    [roomId],
  );

  // 세션이 바뀌거나(진입·이탈) 재동기화 신호가 오면 분기를 서버 것에 맞춘다
  useEffect(() => {
    if (!sessionId) return;

    let active = true;

    void fetchOps(sessionId).then((next) => {
      if (active) commitOps(sessionId, next);
    });

    return () => {
      active = false;
    };
  }, [sessionId, resyncToken, fetchOps, commitOps]);

  // ── 분기 op 수신 ──────────────────────────────────────
  useEffect(() => {
    if (!channel || !sessionId) return;

    // supabase-js 에는 개별 바인딩 해제 API 가 없다. 세션이 닫히면 핸들러를 무력화한다
    let active = true;

    const resync = () => void fetchOps(sessionId).then((next) => commitOps(sessionId, next));

    channel.on('broadcast', { event: 'variation_op' }, ({ payload }: { payload: VariationOpBroadcast }) => {
      if (!active) return;

      // 내가 아는 세션이 아니다 — 방 상태부터 따라잡아야 한다
      if (payload.session_id !== sessionId) {
        void syncRoom();

        return;
      }

      const op = parseBoardOp({
        seq: payload.seq,
        actor_id: payload.actor_id,
        kind: payload.kind,
        payload: payload.payload,
      });

      if (!op) {
        resync();

        return;
      }

      const current = opsOf(loadedRef.current, sessionId);
      const lastSeq = current[current.length - 1]?.seq ?? 0;
      // 절단이 seq 를 되돌리기도 한다. 메인 수순과 똑같은 규칙으로 판정한다
      const arrival = classifyArrival(op.seq, payload.truncated, lastSeq);

      if (arrival === 'duplicate') return;

      if (arrival === 'resync') {
        resync();

        return;
      }

      commitOps(sessionId, [...current.filter((row) => row.seq < op.seq), op]);
    });

    return () => {
      active = false;
    };
  }, [channel, sessionId, opsOf, fetchOps, commitOps, syncRoom]);

  // ── 분기 재생 ─────────────────────────────────────────
  const replayed = useMemo(() => replayVariation(history, branchIndex, ops), [history, branchIndex, ops]);

  useEffect(() => {
    if (replayed.rejected.length === 0) return;

    console.warn('[variation] 규칙 위반으로 건너뛴 분기 수순', replayed.rejected);
  }, [replayed]);

  const totalMoves = replayed.variation.moveHistory.length;
  const viewIndex = clamp(room.variationViewIndex, totalMoves);
  const board = replayed.variation.boardHistory[viewIndex] ?? replayed.variation.initialBoard;

  // 넘겨준 수순만큼 번호가 그려진다. 앞으로 둘 수까지 보이면 안 된다
  const visibleVariation = useMemo(() => replayed.variation.slice(0, viewIndex + 1), [replayed.variation, viewIndex]);

  // 되감으면 그 뒤의 링도 함께 사라져야 한다
  const currentTurn = useMemo(() => {
    const previous = replayed.variation.moveHistory[viewIndex - 1];

    return previous ? oppositeStoneColor(previous.stone) : replayed.branchTurn;
  }, [replayed, viewIndex]);

  const ringColors = useMemo(() => {
    const colorOf = new Map(members.map((member) => [member.userId, member.color]));
    const next = new Map<string, string>();

    for (const [key, actorId] of actorsUpTo(replayed.variation, replayed.moveActors, viewIndex)) {
      const color = colorOf.get(actorId);

      if (color) next.set(key, color);
    }

    return next;
  }, [replayed, viewIndex, members]);

  // ── 분기 착수 ─────────────────────────────────────────
  const play = useCallback(
    async (coord: Coordinate) => {
      if (!sessionId || !canPlay) return;

      const expectedIndex = viewIndex;
      const stone = currentTurn;

      // 1) 로컬 검증 — 착수금지 · 패 · 따냄. 패는 원본 구간까지 봐야 하므로 분기 앞을 이어 붙인다
      const nextBoard = standardRuleProcessor.validateMoveAndUpdate(
        board,
        new Move(coord, stone),
        replayed.boardHistory.slice(0, replayed.priorLength + expectedIndex),
      );

      if (!nextBoard) {
        toast.error('둘 수 없는 자리입니다.');

        return;
      }

      // 2) 낙관적 렌더 — 서버 응답을 기다리지 않고 돌부터 보인다
      const previousOps = opsOf(loadedRef.current, sessionId);
      const payload = { y: coord.y, x: coord.x, stone };

      commitOps(sessionId, [
        ...previousOps.filter((row) => row.seq <= expectedIndex),
        { seq: expectedIndex + 1, actorId: meId, kind: 'play', payload },
      ]);
      patchRoom({ variationViewIndex: expectedIndex + 1 });

      const opponent = oppositeStoneColor(stone);

      playStone(board.countStones(opponent) - nextBoard.countStones(opponent));

      // 3) 커밋. 절단과 INSERT 와 분기 위치 갱신이 한 트랜잭션이다
      const { error } = await getSupabase().rpc('play_variation_move', {
        p_room_id: roomId,
        p_session_id: sessionId,
        p_expected_index: expectedIndex,
        p_kind: 'play',
        p_payload: payload,
      });

      if (!error) return;

      // 4) 실패 — 롤백하고 서버 상태로 되맞춘다
      commitOps(sessionId, previousOps);

      const [next] = await Promise.all([fetchOps(sessionId), syncRoom()]);

      commitOps(sessionId, next);

      const message = error.message ?? '';

      if (message.includes('stale_variation_index')) toast.error('다른 참가자가 먼저 두었습니다. 화면을 갱신했습니다.');
      else if (message.includes('variation_closed')) toast.error('참고도가 종료되었습니다.');
      else if (message.includes('forbidden')) toast.error('지금은 판을 조작할 수 없습니다.');
      else toast.error('참고도에 두지 못했습니다.');
    },
    [
      sessionId,
      canPlay,
      viewIndex,
      currentTurn,
      board,
      replayed,
      meId,
      roomId,
      opsOf,
      commitOps,
      patchRoom,
      playStone,
      fetchOps,
      syncRoom,
    ],
  );

  // ── 분기 수순 이동 ────────────────────────────────────
  const moveTo = useCallback(
    (index: number) => {
      if (!sessionId || !canPlay) return;

      const next = clamp(index, totalMoves);

      if (next === viewIndex) return;

      patchRoom({ variationViewIndex: next });

      void getSupabase()
        .from('rooms')
        .update({ variation_view_index: next })
        .eq('id', roomId)
        .then(({ error }) => {
          if (!error) return;

          void syncRoom();
          toast.error('참고도 수순을 옮기지 못했습니다.');
        });
    },
    [sessionId, canPlay, totalMoves, viewIndex, patchRoom, roomId, syncRoom],
  );

  // ── 진입 · 이탈 ───────────────────────────────────────
  const enter = useCallback(async () => {
    setPending(true);

    const { data, error } = await getSupabase().rpc('enter_variation', { p_room_id: roomId });

    setPending(false);

    if (error || !data) {
      await syncRoom();
      toast.error('놓아보기를 시작하지 못했습니다.');

      return;
    }

    // 낙관적 — 내 화면부터 분기로 들어간다. 나머지는 rooms 트리거의 'room' 이벤트로 따라온다
    patchRoom({ variationSessionId: data, variationStartedBy: meId, variationViewIndex: 0 });
  }, [roomId, meId, patchRoom, syncRoom]);

  const exit = useCallback(async () => {
    setPending(true);

    const { error } = await getSupabase().rpc('exit_variation', { p_room_id: roomId });

    setPending(false);

    if (error) {
      await syncRoom();
      toast.error('놓아보기를 끝내지 못했습니다.');

      return;
    }

    patchRoom({ variationSessionId: null, variationStartedBy: null, variationViewIndex: 0 });
  }, [roomId, patchRoom, syncRoom]);

  const value = useMemo<VariationValue>(
    () => ({
      isActive,
      startedBy: room.variationStartedBy,
      board,
      visibleVariation,
      currentTurn,
      viewIndex,
      totalMoves,
      ringColors,
      play: (coord) => void play(coord),
      moveTo,
      enter: () => void enter(),
      exit: () => void exit(),
      isPending,
    }),
    [
      isActive,
      room.variationStartedBy,
      board,
      visibleVariation,
      currentTurn,
      viewIndex,
      totalMoves,
      ringColors,
      play,
      moveTo,
      enter,
      exit,
      isPending,
    ],
  );

  return <VariationContext.Provider value={value}>{children}</VariationContext.Provider>;
}

export function useVariation() {
  const value = useContext(VariationContext);

  if (!value) throw new Error('useVariation 은 VariationProvider 안에서만 쓸 수 있습니다.');

  return value;
}
