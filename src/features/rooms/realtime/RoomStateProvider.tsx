'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { canPlay as canPlayBoard } from '@/features/rooms/permissions';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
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
  /** 낙관적 갱신. 서버 응답을 기다리지 않고 화면부터 움직일 때 쓴다 */
  patchRoom: (patch: Partial<LiveRoom>) => void;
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
  const { channel, meId, resyncToken } = useRoomChannel();
  const [room, setRoom] = useState<LiveRoom>(() => toLiveRoom(initialRoom));

  const roomId = initialRoom.id;

  const patchRoom = useCallback((patch: Partial<LiveRoom>) => setRoom((prev) => ({ ...prev, ...patch })), []);

  const syncRoom = useCallback(async () => {
    const { data } = await getSupabase()
      .from('rooms')
      .select(
        'title, locked, owner_id, edit_mode, view_index, variation_session_id, variation_started_by, variation_view_index',
      )
      .eq('id', roomId)
      .maybeSingle();

    if (data) setRoom(toLiveRoom(data));
  }, [roomId]);

  useEffect(() => {
    if (!channel) return;

    // supabase-js 에는 개별 바인딩 해제 API 가 없다. 언마운트 후에는 핸들러를 무력화한다
    let active = true;

    channel.on('broadcast', { event: 'room' }, ({ payload }: { payload: RoomBroadcast }) => {
      if (!active) return;

      setRoom({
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
  }, [channel]);

  // 구독 성립 · 탭 복귀 · 네트워크 복구 — 놓친 방 상태를 회수한다
  useEffect(() => {
    if (resyncToken === 0) return;

    // setState 는 fetch 가 끝난 뒤에 일어난다 — 렌더 중 동기 갱신이 아니다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void syncRoom();
  }, [resyncToken, syncRoom]);

  const value = useMemo<RoomStateValue>(() => {
    const isOwner = room.ownerId === meId;

    return {
      room,
      roomId,
      meId,
      isOwner,
      canPlay: canPlayBoard({ locked: room.locked, isOwner, role: myRole }),
      patchRoom,
      syncRoom,
    };
  }, [room, roomId, meId, myRole, patchRoom, syncRoom]);

  return <RoomStateContext.Provider value={value}>{children}</RoomStateContext.Provider>;
}

export function useRoomState() {
  const value = useContext(RoomStateContext);

  if (!value) throw new Error('useRoomState 는 RoomStateProvider 안에서만 쓸 수 있습니다.');

  return value;
}
