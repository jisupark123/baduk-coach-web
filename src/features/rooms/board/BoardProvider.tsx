'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Board,
  Coordinate,
  Move,
  SequenceHistory,
  Stone,
  oppositeStoneColor,
  standardRuleProcessor,
  useSound,
  type StoneColor,
} from '@dodagames/go';
import { toast } from 'sonner';

import { boardAltClickAction, boardClickAction } from '@/features/rooms/board/click';
import { classifyArrival, parseBoardOp, type BoardOp } from '@/features/rooms/board/op-types';
import { replay, turnAt } from '@/features/rooms/board/ops';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { getSupabase } from '@/shared/lib/supabase/client';

/** `play_main_move` 가 쏘는 `op` broadcast 페이로드. SQL 과 키 이름이 일치해야 한다 */
type OpBroadcast = {
  seq: number;
  actor_id: string;
  kind: string;
  payload: unknown;
  truncated: number;
};

/** 확인을 기다리는 절단 착수 */
export type PendingTruncate = {
  coord: Coordinate;
  /** 지워질 수의 개수 */
  count: number;
};

type BoardValue = {
  /** 메인 수순 전체 */
  history: SequenceHistory;
  /** 현재 재생 위치의 반상 */
  board: Board;
  /** 현재 위치의 마지막 착수. 반상에 ▲ 표시용 */
  currentMove: Move | null;
  /** 현재 위치까지 잘라낸 수순 — CanvasBoard 의 번호 매김에 넘긴다 */
  visibleHistory: SequenceHistory;
  /** 지금 둘 차례인 색 */
  currentTurn: StoneColor;
  viewIndex: number;
  totalMoves: number;

  /** 판 클릭 · 우클릭 */
  handleSelect: (coord: Coordinate) => void;
  handleAltSelect: () => void;
  /** 컨트롤 바 · 슬라이더 */
  moveTo: (index: number) => void;

  /** 절단 확인 다이얼로그 */
  pendingTruncate: PendingTruncate | null;
  confirmTruncate: () => void;
  cancelTruncate: () => void;
};

const BoardContext = createContext<BoardValue | null>(null);

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export function BoardProvider({
  boardSize,
  initialOps,
  children,
}: {
  boardSize: number;
  initialOps: BoardOp[];
  children: ReactNode;
}) {
  const { channel, meId, resyncToken } = useRoomChannel();
  const { roomId, room, canPlay, patchRoom, syncRoom } = useRoomState();
  const { playStone } = useSound();

  const [ops, setOps] = useState<BoardOp[]>(initialOps);
  const [pendingTruncate, setPendingTruncate] = useState<PendingTruncate | null>(null);

  // 이벤트 핸들러가 최신 수순을 보려면 ref 가 필요하다.
  // state 만 쓰면 채널 콜백이 구독 시점의 낡은 배열을 붙잡는다.
  const opsRef = useRef(ops);

  const commitOps = useCallback((next: BoardOp[]) => {
    opsRef.current = next;
    setOps(next);
  }, []);

  const initialBoard = useMemo(() => new Board(boardSize), [boardSize]);

  const { history, rejected } = useMemo(() => replay(initialBoard, ops), [initialBoard, ops]);

  // 규칙에 어긋나는 op 이 로그에 들어왔다는 뜻. 조용히 넘기면 반상이 어긋난 채로 굳는다
  useEffect(() => {
    if (rejected.length === 0) return;

    console.warn('[board] 규칙 위반으로 건너뛴 수순', rejected);
  }, [rejected]);

  const totalMoves = history.moveHistory.length;
  const viewIndex = clamp(room.viewIndex, totalMoves);
  const board = history.boardHistory[viewIndex] ?? initialBoard;
  const currentMove = history.moveHistory[viewIndex - 1] ?? null;
  const currentTurn = turnAt(history, viewIndex);

  // CanvasBoard 는 넘겨준 수순만큼 번호를 그린다. 앞으로 둘 수까지 보이면 안 된다
  const visibleHistory = useMemo(() => history.slice(0, viewIndex + 1), [history, viewIndex]);

  /** 서버가 진실이다. 로컬 수순을 통째로 서버 것으로 교체한다 */
  const syncFromDb = useCallback(async () => {
    const { data } = await getSupabase()
      .from('board_ops')
      .select('seq, actor_id, kind, payload')
      .eq('room_id', roomId)
      .order('seq', { ascending: true });

    if (!data) return;

    commitOps(data.map(parseBoardOp).filter((op): op is BoardOp => op !== null));
  }, [roomId, commitOps]);

  // 구독 성립 · 탭 복귀 · 네트워크 복구
  useEffect(() => {
    if (resyncToken === 0) return;

    // setState 는 fetch 가 끝난 뒤에 일어난다 — 렌더 중 동기 갱신이 아니다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void syncFromDb();
  }, [resyncToken, syncFromDb]);

  // ── op 수신 ────────────────────────────────────────────
  useEffect(() => {
    if (!channel) return;

    let active = true;

    channel.on('broadcast', { event: 'op' }, ({ payload }: { payload: OpBroadcast }) => {
      if (!active) return;

      const op = parseBoardOp({
        seq: payload.seq,
        actor_id: payload.actor_id,
        kind: payload.kind,
        payload: payload.payload,
      });

      if (!op) {
        void syncFromDb();

        return;
      }

      const { current } = opsRef;
      const lastSeq = current[current.length - 1]?.seq ?? 0;
      const arrival = classifyArrival(op.seq, payload.truncated, lastSeq);

      if (arrival === 'duplicate') return;
      if (arrival === 'resync') {
        void syncFromDb();

        return;
      }

      // 절단은 남의 수순을 말없이 지운다. 지운 사람 말고 나머지에게 알린다
      if (arrival === 'truncate' && payload.actor_id !== meId) {
        toast.warning(`${op.seq - 1}수 이후의 수순이 새 착수로 대체되었습니다.`);
      }

      commitOps([...current.filter((row) => row.seq < op.seq), op]);
    });

    // 새 SGF 적재 — 수순이 통째로 갈렸다. 이어붙이기로는 따라올 수 없으니 전부 다시 읽는다
    channel.on('broadcast', { event: 'board_reset' }, ({ payload }: { payload: { actor_id: string } }) => {
      if (!active) return;

      void Promise.all([syncFromDb(), syncRoom()]);

      if (payload.actor_id !== meId) toast.info('새 기보를 불러왔습니다.');
    });

    return () => {
      active = false;
    };
  }, [channel, meId, commitOps, syncFromDb, syncRoom]);

  // ── 착수 ──────────────────────────────────────────────
  const commitMove = useCallback(
    async (coord: Coordinate) => {
      const expectedIndex = viewIndex;
      const stone = currentTurn;
      const move = new Move(coord, stone);

      // 1) 로컬 검증 — 착수금지 · 패 · 따냄
      const nextBoard = standardRuleProcessor.validateMoveAndUpdate(
        board,
        move,
        history.boardHistory.slice(0, expectedIndex + 1),
      );

      if (!nextBoard) {
        toast.error('둘 수 없는 자리입니다.');

        return;
      }

      // 2) 낙관적 렌더 — 서버 응답을 기다리지 않고 돌부터 보인다
      const previousOps = opsRef.current;

      commitOps([
        ...previousOps.filter((row) => row.seq <= expectedIndex),
        { seq: expectedIndex + 1, actorId: meId, kind: 'play', payload: { y: coord.y, x: coord.x, stone } },
      ]);
      patchRoom({ viewIndex: expectedIndex + 1 });

      // 착수음은 따낸 돌 수에 따라 달라진다
      const opponent = oppositeStoneColor(stone);

      playStone(board.countStones(opponent) - nextBoard.countStones(opponent));

      // 3) 커밋. 절단과 INSERT 와 view_index 갱신이 한 트랜잭션이다
      const { error } = await getSupabase().rpc('play_main_move', {
        p_room_id: roomId,
        p_expected_index: expectedIndex,
        p_kind: 'play',
        p_payload: { y: coord.y, x: coord.x, stone },
      });

      if (!error) return;

      // 4) 실패 — 롤백하고 서버 상태로 되맞춘다
      commitOps(previousOps);
      await Promise.all([syncFromDb(), syncRoom()]);

      const message = error.message ?? '';

      if (message.includes('stale_index')) toast.error('다른 참가자가 먼저 두었습니다. 화면을 갱신했습니다.');
      else if (message.includes('edit_mode_off')) toast.error('착수 모드가 꺼졌습니다.');
      else if (message.includes('forbidden')) toast.error('지금은 판을 조작할 수 없습니다.');
      else toast.error('착수에 실패했습니다.');
    },
    [viewIndex, currentTurn, board, history, meId, roomId, commitOps, patchRoom, playStone, syncFromDb, syncRoom],
  );

  // ── 재생 위치 이동 ────────────────────────────────────
  const moveTo = useCallback(
    (index: number) => {
      if (!canPlay) return;

      // 변화도가 열려 있는 동안 재생 위치는 잠긴다 — 그 값이 곧 분기 기준점이라
      // 움직이면 분기가 딛고 선 반상이 통째로 어긋난다 (DB 의 guard_room_columns 가 최종 관문)
      if (room.variationSessionId) return;

      const next = clamp(index, totalMoves);

      if (next === viewIndex) return;

      patchRoom({ viewIndex: next });

      void getSupabase()
        .from('rooms')
        .update({ view_index: next })
        .eq('id', roomId)
        .then(({ error }) => {
          if (!error) return;

          void syncRoom();
          toast.error('재생 위치를 옮기지 못했습니다.');
        });
    },
    [canPlay, room.variationSessionId, totalMoves, viewIndex, patchRoom, roomId, syncRoom],
  );

  // ── 판 클릭 라우팅 ────────────────────────────────────
  const handleSelect = useCallback(
    (coord: Coordinate) => {
      const action = boardClickAction({
        canPlay,
        editMode: room.editMode,
        occupied: board.get(coord.y, coord.x) !== Stone.EMPTY,
        viewIndex,
        totalMoves,
      });

      if (action === 'none') return;
      if (action === 'redo') {
        moveTo(viewIndex + 1);

        return;
      }

      // 뒤 수순이 사라지는 조작이라 확인을 받는다
      if (action === 'play-truncate') {
        setPendingTruncate({ coord, count: totalMoves - viewIndex });

        return;
      }

      void commitMove(coord);
    },
    [canPlay, room.editMode, board, viewIndex, totalMoves, moveTo, commitMove],
  );

  const handleAltSelect = useCallback(() => {
    if (boardAltClickAction({ canPlay, viewIndex }) === 'none') return;

    moveTo(viewIndex - 1);
  }, [canPlay, viewIndex, moveTo]);

  const confirmTruncate = useCallback(() => {
    if (!pendingTruncate) return;

    setPendingTruncate(null);
    void commitMove(pendingTruncate.coord);
  }, [pendingTruncate, commitMove]);

  const cancelTruncate = useCallback(() => setPendingTruncate(null), []);

  // 착수 토글이 꺼지거나 권한을 잃으면 열려 있던 확인창은 의미가 없다.
  // 상태를 지우는 대신 읽을 때 걸러낸다 — 취소 사유가 사라지면 확인창은 그대로 다시 살아난다
  const activeTruncate = room.editMode && canPlay ? pendingTruncate : null;

  const value = useMemo<BoardValue>(
    () => ({
      history,
      board,
      currentMove,
      visibleHistory,
      currentTurn,
      viewIndex,
      totalMoves,
      handleSelect,
      handleAltSelect,
      moveTo,
      pendingTruncate: activeTruncate,
      confirmTruncate,
      cancelTruncate,
    }),
    [
      history,
      board,
      currentMove,
      visibleHistory,
      currentTurn,
      viewIndex,
      totalMoves,
      handleSelect,
      handleAltSelect,
      moveTo,
      activeTruncate,
      confirmTruncate,
      cancelTruncate,
    ],
  );

  return <BoardContext.Provider value={value}>{children}</BoardContext.Provider>;
}

export function useBoard() {
  const value = useContext(BoardContext);

  if (!value) throw new Error('useBoard 는 BoardProvider 안에서만 쓸 수 있습니다.');

  return value;
}
