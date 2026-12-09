'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Board, Coordinate, Move, SequenceHistory, Stone, useSound, type StoneColor } from '@dodagames/go';
import { toast } from 'sonner';

import { boardAltClickAction, boardClickAction } from '@/features/rooms/board/click';
import { parseBoardOp, type BoardOp } from '@/features/rooms/board/op-types';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { SequenceLine } from '@/features/rooms/sequence/line';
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
  /** 클릭한 시점의 재생 위치. 확인하는 동안 수순이 바뀌면 이 확인은 무효다 */
  fromIndex: number;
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
  const { roomId, room, canPlay, writeRoom, syncRoom } = useRoomState();
  const { playStone } = useSound();

  const [ops, setOps] = useState<readonly BoardOp[]>(initialOps);
  const [pendingTruncate, setPendingTruncate] = useState<PendingTruncate | null>(null);

  const initialBoard = useMemo(() => new Board(boardSize), [boardSize]);

  const opened = useMemo(() => SequenceLine.main(initialBoard, ops), [initialBoard, ops]);
  const line = useMemo(() => opened.withViewIndex(room.viewIndex), [opened, room.viewIndex]);

  // 이벤트 핸들러가 최신 수순을 보려면 ref 가 필요하다.
  // state 만 쓰면 채널 콜백이 구독 시점의 낡은 인스턴스를 붙잡는다.
  const lineRef = useRef(line);

  useEffect(() => {
    lineRef.current = line;
  }, [line]);

  /** 로컬 커밋 — ref 를 동기로 먼저 갱신해야 연속 broadcast 에서 낡은 로그를 보지 않는다 */
  const commitLine = useCallback((next: SequenceLine) => {
    lineRef.current = next;
    setOps(next.ops);
  }, []);

  const { rejected } = line;

  // 규칙에 어긋나는 op 이 로그에 들어왔다는 뜻. 조용히 넘기면 반상이 어긋난 채로 굳는다
  useEffect(() => {
    if (rejected.length === 0) return;

    console.warn('[board] 규칙 위반으로 건너뛴 수순', rejected);
  }, [rejected]);

  const { history, board, currentMove, currentTurn, viewIndex, totalMoves } = line;
  // CanvasBoard 는 넘겨준 수순만큼 번호를 그린다. 앞으로 둘 수까지 보이면 안 된다
  const visibleHistory = line.visible;

  /** 서버가 진실이다. 로컬 수순을 통째로 서버 것으로 교체한다 */
  const syncFromDb = useCallback(async () => {
    const { data } = await getSupabase()
      .from('board_ops')
      .select('seq, actor_id, kind, payload')
      .eq('room_id', roomId)
      .order('seq', { ascending: true });

    if (!data) return;

    commitLine(lineRef.current.withOps(data.map(parseBoardOp).filter((op): op is BoardOp => op !== null)));
  }, [roomId, commitLine]);

  // 구독 성립 · 탭 복귀 · 네트워크 복구
  useEffect(() => {
    if (resyncToken === 0) return;

    // setState 는 fetch 가 끝난 뒤에 일어난다 — 렌더 중 동기 갱신이 아니다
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

      const arrival = lineRef.current.receive(op, payload.truncated);

      if (arrival.kind === 'apply' || arrival.kind === 'truncate') {
        // 절단은 남의 수순을 말없이 지운다. 지운 사람 말고 나머지에게 알린다
        if (arrival.kind === 'truncate' && payload.actor_id !== meId) {
          toast.warning(`${op.seq - 1}수 이후의 수순이 새 착수로 대체되었습니다.`);
        }

        commitLine(arrival.line);

        return;
      }

      if (arrival.kind === 'resync') void syncFromDb();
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
  }, [channel, meId, commitLine, syncFromDb, syncRoom]);

  // ── 착수 ──────────────────────────────────────────────
  const commitMove = useCallback(
    async (coord: Coordinate) => {
      // 1) 로컬 검증 — 착수금지 · 패 · 따냄
      const previous = lineRef.current;
      const result = previous.play(coord, meId);

      // 둘 수 없는 자리(착수금지 · 패 · 이미 돌이 있음)는 조용히 무시한다 — 판에 아무 일도 없는 것으로 충분하다
      if (!result) return;

      // 2) 낙관적 렌더 — 서버 응답을 기다리지 않고 돌부터 보인다
      commitLine(result.line);

      // 착수음은 따낸 돌 수에 따라 달라진다
      playStone(result.captured);

      // 3) 커밋. 절단과 INSERT 와 view_index 갱신이 한 트랜잭션이다.
      // writeRoom 이어야 연달아 둘 때 앞 수의 room broadcast 가 재생 위치를 되돌리지 않는다
      const { error } = await writeRoom({ viewIndex: result.expectedIndex + 1 }, () =>
        getSupabase().rpc('play_main_move', {
          p_room_id: roomId,
          p_expected_index: result.expectedIndex,
          p_kind: 'play',
          p_payload: result.payload,
        }),
      );

      if (!error) return;

      // 4) 실패 — 롤백하고 서버 상태로 되맞춘다
      commitLine(previous);
      await Promise.all([syncFromDb(), syncRoom()]);

      const message = error.message ?? '';

      if (message.includes('stale_index')) toast.error('다른 참가자가 먼저 두었습니다. 화면을 갱신했습니다.');
      else if (message.includes('edit_mode_off')) toast.error('보기 전용으로 바뀌어 둘 수 없습니다.');
      else if (message.includes('forbidden')) toast.error('지금은 판을 조작할 수 없습니다.');
      else toast.error('착수에 실패했습니다.');
    },
    [meId, roomId, commitLine, writeRoom, playStone, syncFromDb, syncRoom],
  );

  // ── 재생 위치 이동 ────────────────────────────────────
  const moveTo = useCallback(
    (index: number) => {
      if (!canPlay) return;

      // 변화도가 열려 있는 동안 재생 위치는 잠긴다 — 그 값이 곧 분기 기준점이라
      // 움직이면 분기가 딛고 선 반상이 통째로 어긋난다 (DB 의 guard_room_columns 가 최종 관문)
      if (room.variationSessionId) return;

      const moved = line.moveTo(index);

      if (!moved) return;

      const next = moved.viewIndex;

      void writeRoom({ viewIndex: next }, () =>
        getSupabase().from('rooms').update({ view_index: next }).eq('id', roomId),
      ).then(({ error }) => {
        if (!error) return;

        void syncRoom();
        toast.error('재생 위치를 옮기지 못했습니다.');
      });
    },
    [canPlay, room.variationSessionId, line, writeRoom, roomId, syncRoom],
  );

  // ── 판 클릭 라우팅 ────────────────────────────────────
  const handleSelect = useCallback(
    (coord: Coordinate) => {
      const action = boardClickAction({
        canPlay,
        editMode: room.editMode,
        occupied: line.board.get(coord) !== Stone.EMPTY,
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
        setPendingTruncate({ coord, count: line.movesAhead, fromIndex: viewIndex });

        return;
      }

      void commitMove(coord);
    },
    [canPlay, room.editMode, line, viewIndex, totalMoves, moveTo, commitMove],
  );

  const handleAltSelect = useCallback(() => {
    if (boardAltClickAction({ canPlay, viewIndex }) === 'none') return;

    moveTo(viewIndex - 1);
  }, [canPlay, viewIndex, moveTo]);

  const confirmTruncate = useCallback(() => {
    if (!pendingTruncate) return;

    setPendingTruncate(null);

    // 확인창이 떠 있는 동안 남이 두거나 재생 위치를 옮겼다면, 사용자가 동의한 절단과 실제 절단이 다르다
    const { current } = lineRef;

    if (current.viewIndex !== pendingTruncate.fromIndex || current.movesAhead !== pendingTruncate.count) {
      toast.error('그사이 수순이 바뀌어 착수를 취소했습니다.');

      return;
    }

    void commitMove(pendingTruncate.coord);
  }, [pendingTruncate, commitMove]);

  const cancelTruncate = useCallback(() => setPendingTruncate(null), []);

  // 보기 전용으로 바뀌거나, 누가 놓아보기를 열었거나, 권한을 잃으면 열려 있던 확인창은 의미가 없다.
  // 상태를 지우는 대신 읽을 때 걸러낸다 — 취소 사유가 사라지면 확인창은 그대로 다시 살아난다
  const activeTruncate = room.editMode && !room.variationSessionId && canPlay ? pendingTruncate : null;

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
