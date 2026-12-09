'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import type { RoomMemberWithProfile } from '@/features/rooms/types';

/**
 * 방장 변경 안내. UI 는 없다.
 *
 * 방장은 위임 · 방장의 퇴장 · 방장의 신호가 멤버 유예 시간(`MEMBER_GRACE_MS`) 이상 끊겼을 때 서버가 넘기는
 * 경우(`private.expire_idle_members`)에 바뀐다. 어느 쪽이든 `room` broadcast 로 도착한다.
 */
export function OwnerChangeNotice({ members }: { members: RoomMemberWithProfile[] }) {
  const { meId } = useRoomChannel();
  const { room } = useRoomState();

  const { ownerId } = room;

  // 마운트 이후 방장이 바뀌면 전원에게 알린다
  const previousOwnerRef = useRef(ownerId);

  useEffect(() => {
    if (previousOwnerRef.current === ownerId) return;

    previousOwnerRef.current = ownerId;

    if (ownerId === meId) {
      toast.info('방장이 되었습니다.');

      return;
    }

    const nickname = members.find((member) => member.userId === ownerId)?.nickname;

    toast.info(nickname ? `${nickname}님이 방장이 되었습니다.` : '방장이 바뀌었습니다.');
  }, [ownerId, meId, members]);

  return null;
}
