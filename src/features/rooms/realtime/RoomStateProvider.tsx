'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { canPlay as canPlayBoard } from '@/features/rooms/permissions';
import { mergeServerState } from '@/features/rooms/realtime/optimistic';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useSafeRefresh } from '@/features/rooms/realtime/useSafeRefresh';
import type { Room } from '@/features/rooms/types';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 방 전원이 공유하는 방 상태. `rooms` 한 행이 그대로 단일 진실이다.
 *
 * 잠금 · 착수 토글 · 재생 위치는 전부 여기 모여 있어서, 누가 바꾸든
 * 트리거가 쏜 `room` broadcast 한 건으로 모든 화면이 같이 움직인다.
 */
export type LiveRoom = {
  title: string;
  locked: boolean;
  ownerId: string;
  editMode: boolean;
  viewIndex: number;
  variationSessionId: string | null;
  /** 놓아보기를 연 사람. 배너에 이름을 띄운다 */
  variationStartedBy: string | null;
  /** 참고도 재생 위치. 원본 view_index 와 다른 축이다 (분기 시작점 기준) */
  variationViewIndex: number;
};

type RoomStateValue = {
  room: LiveRoom;
  roomId: string;
  meId: string;
  isOwner: boolean;
  /** 내 역할 · 잠금까지 반영한 판 조작 권한 */
  canPlay: boolean;
  /** 브라우저가 오프라인인가. 오프라인에서는 판을 조작할 수 없다 */
  isOffline: boolean;
  /** 낙관적 갱신. 서버 응답을 기다리지 않고 화면부터 움직일 때 쓴다 */
  patchRoom: (patch: Partial<LiveRoom>) => void;
  /**
   * 낙관적 갱신 + 서버 쓰기. `write` 가 끝날 때까지 `patch` 의 필드는 서버 broadcast · 재조회가 덮어쓰지 않는다.
   * 연달아 쓰는 값(재생 위치 등)은 `patchRoom` 대신 이걸 써야 앞선 쓰기의 메아리에 값이 되돌아가지 않는다.
   */
  writeRoom: <T>(patch: Partial<LiveRoom>, write: () => PromiseLike<T>) => Promise<T>;
  /**
   * 내가 방을 나가는 중임을 알린다. 나가는 중에 방이 사라진 것으로 감지돼도 새로고침하지 않는다 —
   * 서버 액션의 redirect('/') 와 경합해 홈이 아니라 not-found 로 떨어진다
   */
  setExiting: (exiting: boolean) => void;
  /** rooms 를 다시 읽어 로컬 상태를 서버에 맞춘다 */
  syncRoom: () => Promise<void>;
};

const RoomStateContext = createContext<RoomStateValue | null>(null);

const toLiveRoom = (
  row: Pick<
    Room,
    | 'title'
    | 'locked'
    | 'owner_id'
    | 'edit_mode'
    | 'view_index'
    | 'variation_session_id'
    | 'variation_started_by'
    | 'variation_view_index'
  >,
): LiveRoom => ({
  title: row.title,
  locked: row.locked,
  ownerId: row.owner_id,
  editMode: row.edit_mode,
  viewIndex: row.view_index,
  variationSessionId: row.variation_session_id,
  variationStartedBy: row.variation_started_by,
  variationViewIndex: row.variation_view_index,
});

/** `notify_room_change()` 가 싣는 페이로드. SQL 과 키 이름이 일치해야 한다 */
type RoomBroadcast = {
  title: string;
  locked: boolean;
  owner_id: string;
  edit_mode: boolean;
  view_index: number;
  variation_session_id: string | null;
  variation_started_by: string | null;
  variation_view_index: number;
};

export function RoomStateProvider({
  room: initialRoom,
  myRole,
  children,
}: {
  room: Room;
  myRole: string;
  children: ReactNode;
}) {
  const { channel, meId, resyncToken, connection } = useRoomChannel();
  const safeRefresh = useSafeRefresh();
  const [room, setRoom] = useState<LiveRoom>(() => toLiveRoom(initialRoom));

  const roomId = initialRoom.id;
  const exitingRef = useRef(false);
  const setExiting = useCallback((exiting: boolean) => {
    exitingRef.current = exiting;
  }, []);

  const patchRoom = useCallback((patch: Partial<LiveRoom>) => setRoom((prev) => ({ ...prev, ...patch })), []);

  // 진행 중인 내 쓰기(필드별 개수)와, 그동안 서버 값을 막아 둔 적이 있는지
  const pendingWritesRef = useRef(new Map<keyof LiveRoom, number>());
  const maskedRef = useRef(false);

  /** 서버 상태 반영. 쓰기가 진행 중인 필드는 로컬 값을 지킨다 (`mergeServerState`) */
  const applyServerRoom = useCallback((server: LiveRoom) => {
    setRoom((prev) => {
      const { state, masked } = mergeServerState(prev, server, pendingWritesRef.current);

      // updater 가 두 번 불려도(StrictMode) 같은 결과인 멱등 갱신이다
      if (masked) maskedRef.current = true;

      return state;
    });
  }, []);

  const syncRoom = useCallback(async () => {
    const { data, error } = await getSupabase()
      .from('rooms')
      .select(
        'title, locked, owner_id, edit_mode, view_index, variation_session_id, variation_started_by, variation_view_index',
      )
      .eq('id', roomId)
      .maybeSingle();

    // 네트워크 오류는 다음 재동기화 신호에 맡긴다
    if (error) return;

    // 에러 없이 행이 없다 = 방이 삭제됐거나 추방돼 RLS 가 방을 감췄다. not-found 화면으로 보내야 한다.
    // router.refresh() 는 쓰지 않는다 — loading.tsx 의 Suspense 안에서 던져진 notFound() 는 refresh(전환)
    // 로는 화면에 반영되지 않고 낡은 방 화면이 그대로 남는다. 새 문서로 다시 받으면 not-found 가 그려진다
    if (!data) {
      if (navigator.onLine && !exitingRef.current) window.location.reload();

      return;
    }

    applyServerRoom(toLiveRoom(data));
  }, [roomId, applyServerRoom]);

  const writeRoom = useCallback(
    async <T,>(patch: Partial<LiveRoom>, write: () => PromiseLike<T>): Promise<T> => {
      const pending = pendingWritesRef.current;
      const keys = Object.keys(patch) as (keyof LiveRoom)[];

      for (const key of keys) pending.set(key, (pending.get(key) ?? 0) + 1);

      patchRoom(patch);

      try {
        return await write();
      } finally {
        for (const key of keys) {
          const count = (pending.get(key) ?? 1) - 1;

          if (count > 0) pending.set(key, count);
          else pending.delete(key);
        }

        // 막아 둔 서버 값이 낡은 메아리였는지 남의 새 값이었는지 모른다. 쓰기가 다 끝났으면 한 번 다시 읽는다
        if (pending.size === 0 && maskedRef.current) {
          maskedRef.current = false;
          void syncRoom();
        }
      }
    },
    [patchRoom, syncRoom],
  );

  // 방장이 바뀌면 서버 props 로 내려온 것들(초대 링크 · 입장 요청 · 왕관)이 낡는다. 서버에서 다시 읽는다
  useEffect(() => {
    if (room.ownerId !== initialRoom.owner_id) safeRefresh();
  }, [room.ownerId, initialRoom.owner_id, safeRefresh]);

  useEffect(() => {
    if (!channel) return;

    // supabase-js 에는 개별 바인딩 해제 API 가 없다. 언마운트 후에는 핸들러를 무력화한다
    let active = true;

    // 멤버 변경 — 내가 추방됐거나 방이 사라졌는지 확인한다 (그 경우 syncRoom 이 not-found 로 보낸다)
    channel.on('broadcast', { event: 'members' }, () => {
      if (active) void syncRoom();
    });

    channel.on('broadcast', { event: 'room' }, ({ payload }: { payload: RoomBroadcast }) => {
      if (!active) return;

      applyServerRoom({
        title: payload.title,
        locked: payload.locked,
        ownerId: payload.owner_id,
        editMode: payload.edit_mode,
        viewIndex: payload.view_index,
        variationSessionId: payload.variation_session_id,
        variationStartedBy: payload.variation_started_by,
        variationViewIndex: payload.variation_view_index,
      });
    });

    return () => {
      active = false;
    };
  }, [channel, syncRoom, applyServerRoom]);

  // 구독 성립 · 탭 복귀 · 네트워크 복구 — 놓친 방 상태를 회수한다
  useEffect(() => {
    if (resyncToken === 0) return;

    // setState 는 fetch 가 끝난 뒤에 일어난다 — 렌더 중 동기 갱신이 아니다

    void syncRoom();
  }, [resyncToken, syncRoom]);

  const value = useMemo<RoomStateValue>(() => {
    const isOwner = room.ownerId === meId;
    const isOffline = connection === 'offline';

    return {
      room,
      roomId,
      meId,
      isOwner,
      canPlay: canPlayBoard({ locked: room.locked, isOwner, role: myRole }) && !isOffline,
      isOffline,
      patchRoom,
      writeRoom,
      setExiting,
      syncRoom,
    };
  }, [room, roomId, meId, myRole, connection, patchRoom, writeRoom, setExiting, syncRoom]);

  return <RoomStateContext.Provider value={value}>{children}</RoomStateContext.Provider>;
}

export function useRoomState() {
  const value = useContext(RoomStateContext);

  if (!value) throw new Error('useRoomState 는 RoomStateProvider 안에서만 쓸 수 있습니다.');

  return value;
}
