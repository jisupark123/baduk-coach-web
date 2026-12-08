'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSound, type Board, type Coordinate, type SequenceHistory, type StoneColor } from '@dodagames/go';
import { toast } from 'sonner';

import { useBoard } from '@/features/rooms/board/BoardProvider';
import { parseBoardOp, type BoardOp } from '@/features/rooms/board/op-types';
import { isModeConflict } from '@/features/rooms/mode';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { SequenceLine } from '@/features/rooms/sequence/line';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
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
type LoadedOps = { session: string | null; ops: readonly BoardOp[] };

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
  /** 놓아보기 진입. `firstMove` 를 주면 분기가 열리자마자 그 자리를 참고도 첫 수로 둔다 */
  enter: (firstMove?: Coordinate) => void;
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
 *
 * 판정(재생·낙관적 착수·절단·OCC 토큰·broadcast 도착 판정)은 전부 `SequenceLine` 이 한다.
 * 이 Provider 는 IO(Supabase fetch/RPC, broadcast 수신, toast, 사운드, room patch)만 맡는다.
 */
export function VariationProvider({ members, children }: { members: RoomMemberWithProfile[]; children: ReactNode }) {
  const { channel, meId, resyncToken } = useRoomChannel();
  const { roomId, room, canPlay, patchRoom, writeRoom, syncRoom } = useRoomState();
  const { history, viewIndex: branchIndex } = useBoard();
  const { playStone } = useSound();

  const [loaded, setLoaded] = useState<LoadedOps>({ session: null, ops: EMPTY_OPS });
  const [isPending, setPending] = useState(false);

  /** 진입과 함께 둘 첫 수. 세션이 열리고 그 세션의 분기를 서버에서 읽어 온 뒤에 둔다 */
  const queuedMoveRef = useRef<{ session: string; coord: Coordinate } | null>(null);

  const sessionId = room.variationSessionId;
  const isActive = sessionId !== null;

  /** 지금 세션의 op 만 꺼낸다. 세션이 닫혔거나 아직 못 읽었으면 분기는 없는 것과 같다 */
  const opsOf = useCallback(
    (source: LoadedOps, session: string | null) =>
      session !== null && source.session === session ? source.ops : EMPTY_OPS,
    [],
  );

  const ops = opsOf(loaded, sessionId);

  // ── 분기 재생 ─────────────────────────────────────────
  const opened = useMemo(() => SequenceLine.branch(history, branchIndex, ops), [history, branchIndex, ops]);
  const branch = useMemo(() => opened.withViewIndex(room.variationViewIndex), [opened, room.variationViewIndex]);

  // 채널 콜백이 최신 분기를 봐야 한다. state 만 쓰면 구독 시점의 낡은 인스턴스를 붙잡는다
  const branchRef = useRef(branch);

  useEffect(() => {
    branchRef.current = branch;
  }, [branch]);

  const commitOps = useCallback((session: string, next: readonly BoardOp[]) => {
    setLoaded({ session, ops: next });
  }, []);

  /** 로컬 커밋 — ref 를 동기로 먼저 갱신해야 연속 broadcast 에서 낡은 로그를 보지 않는다 */
  const commitBranch = useCallback(
    (session: string, next: SequenceLine) => {
      branchRef.current = next;
      commitOps(session, next.ops);
    },
    [commitOps],
  );

  useEffect(() => {
    if (branch.rejected.length === 0) return;

    console.warn('[variation] 규칙 위반으로 건너뛴 분기 수순', branch.rejected);
  }, [branch]);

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

      const arrival = branchRef.current.receive(op, payload.truncated);

      if (arrival.kind === 'apply' || arrival.kind === 'truncate') {
        commitBranch(sessionId, arrival.line);

        return;
      }

      if (arrival.kind === 'resync') resync();
    });

    return () => {
      active = false;
    };
  }, [channel, sessionId, fetchOps, commitOps, commitBranch, syncRoom]);

  const ringColors = useMemo(() => {
    const colorOf = new Map(members.map((member) => [member.userId, member.color]));
    const next = new Map<string, string>();

    for (const [key, actorId] of branch.actors) {
      const color = colorOf.get(actorId);

      if (color) next.set(key, color);
    }

    return next;
  }, [branch, members]);

  // ── 분기 착수 ─────────────────────────────────────────
  const play = useCallback(
    async (coord: Coordinate) => {
      if (!sessionId || !canPlay) return;

      const previous = branchRef.current;
      const result = previous.play(coord, meId);

      if (!result) {
        toast.error('둘 수 없는 자리입니다.');

        return;
      }

      // 낙관적 렌더 — 서버 응답을 기다리지 않고 돌부터 보인다
      commitBranch(sessionId, result.line);
      playStone(result.captured);

      // 커밋. 절단과 INSERT 와 분기 위치 갱신이 한 트랜잭션이다.
      // writeRoom 이어야 연달아 둘 때 앞 수의 room broadcast 가 분기 위치를 되돌리지 않는다
      const { error } = await writeRoom({ variationViewIndex: result.expectedIndex + 1 }, () =>
        getSupabase().rpc('play_variation_move', {
          p_room_id: roomId,
          p_session_id: sessionId,
          p_expected_index: result.expectedIndex,
          p_kind: 'play',
          p_payload: result.payload,
        }),
      );

      if (!error) return;

      // 실패 — 롤백하고 서버 상태로 되맞춘다
      commitBranch(sessionId, previous);

      const [next] = await Promise.all([fetchOps(sessionId), syncRoom()]);

      commitOps(sessionId, next);

      const message = error.message ?? '';

      if (message.includes('stale_variation_index')) toast.error('다른 참가자가 먼저 두었습니다. 화면을 갱신했습니다.');
      else if (message.includes('variation_closed')) toast.error('참고도가 종료되었습니다.');
      else if (message.includes('forbidden')) toast.error('지금은 판을 조작할 수 없습니다.');
      else toast.error('참고도에 두지 못했습니다.');
    },
    [sessionId, canPlay, meId, roomId, commitBranch, commitOps, writeRoom, playStone, fetchOps, syncRoom],
  );

  // ── 분기 수순 이동 ────────────────────────────────────
  const moveTo = useCallback(
    (index: number) => {
      if (!sessionId || !canPlay) return;

      const next = branch.moveTo(index);

      if (!next) return;

      void writeRoom({ variationViewIndex: next.viewIndex }, () =>
        getSupabase().from('rooms').update({ variation_view_index: next.viewIndex }).eq('id', roomId),
      ).then(({ error }) => {
        if (!error) return;

        void syncRoom();
        toast.error('참고도 수순을 옮기지 못했습니다.');
      });
    },
    [sessionId, canPlay, branch, writeRoom, roomId, syncRoom],
  );

  // 진입과 함께 예약한 첫 수 — 분기를 다 읽기 전에 두면 뒤이은 fetch 가 낙관적 돌을 덮어쓴다
  useEffect(() => {
    const queued = queuedMoveRef.current;

    if (!queued) return;

    // 그사이 세션이 닫혔거나 다른 세션으로 바뀌었다면 예약은 의미가 없다
    if (sessionId !== queued.session) {
      if (sessionId !== null) queuedMoveRef.current = null;

      return;
    }

    if (loaded.session !== queued.session) return;

    queuedMoveRef.current = null;
    void play(queued.coord);
  }, [sessionId, loaded, play]);

  // ── 진입 · 이탈 ───────────────────────────────────────
  const enter = useCallback(
    async (firstMove?: Coordinate) => {
      setPending(true);

      const { data, error } = await getSupabase().rpc('enter_variation', { p_room_id: roomId });

      setPending(false);

      if (error || !data) {
        await syncRoom();

        // 그사이 방장이 보기 전용을 켰다 — DB 제약이 막았다
        if (isModeConflict(error?.message)) toast.error('보기 전용이 켜져 있어 놓아보기를 시작할 수 없습니다.');
        else toast.error('놓아보기를 시작하지 못했습니다.');

        return;
      }

      // 낙관적 — 내 화면부터 분기로 들어간다. 나머지는 rooms 트리거의 'room' 이벤트로 따라온다
      if (firstMove) queuedMoveRef.current = { session: data, coord: firstMove };

      patchRoom({ variationSessionId: data, variationStartedBy: meId, variationViewIndex: 0 });
    },
    [roomId, meId, patchRoom, syncRoom],
  );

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
      board: branch.board,
      visibleVariation: branch.visible,
      currentTurn: branch.currentTurn,
      viewIndex: branch.viewIndex,
      totalMoves: branch.totalMoves,
      ringColors,
      play: (coord) => void play(coord),
      moveTo,
      enter: (firstMove) => void enter(firstMove),
      exit: () => void exit(),
      isPending,
    }),
    [isActive, room.variationStartedBy, branch, ringColors, play, moveTo, enter, exit, isPending],
  );

  return <VariationContext.Provider value={value}>{children}</VariationContext.Provider>;
}

export function useVariation() {
  const value = useContext(VariationContext);

  if (!value) throw new Error('useVariation 은 VariationProvider 안에서만 쓸 수 있습니다.');

  return value;
}
