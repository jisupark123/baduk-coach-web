'use client';

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { CLAIM_RETRY_MS, OWNER_GRACE_MS, OWNER_HEARTBEAT_MS, pickSuccessor } from '@/features/rooms/succession';
import type { RoomMemberWithProfile } from '@/features/rooms/types';
import { getSupabase } from '@/shared/lib/supabase/client';

/**
 * 방장 생존 신호 · 이탈 시 승계 · 방장 변경 안내. UI 는 없다.
 *
 * 방장은 30초마다 heartbeat 를 보내고, 다른 멤버는 Presence 에서 방장이 90초 동안 사라져 있으면
 * 승계 후보(pickSuccessor)인 사람이 한 명만 서버에 승계를 요청한다. 최종 판정은 서버가 한다.
 */
export function OwnerPresence({ members }: { members: RoomMemberWithProfile[] }) {
  const { connection, onlineIds, meId, resyncToken } = useRoomChannel();
  const { roomId, room, isOwner, syncRoom } = useRoomState();

  const connected = connection === 'connected';
  const { ownerId } = room;

  // onlineIds 는 presence sync 마다 새 Set 이 된다. 타이머 effect 의 의존성에는 boolean 파생값만 넣고
  // 후보 계산에 쓸 최신값은 ref 로 읽는다 — 안 그러면 90초 타이머가 sync 마다 리셋된다
  const latestRef = useRef({ members, onlineIds });

  useEffect(() => {
    latestRef.current = { members, onlineIds };
  });

  // 1) 방장 heartbeat. 재동기화 신호(탭 복귀 · 네트워크 복구)에도 즉시 한 번 더 보낸다
  useEffect(() => {
    if (!isOwner || !connected) return;

    const beat = () => {
      // rpc 빌더는 then 이 불려야 실행된다. 실패는 다음 heartbeat 가 만회한다
      void getSupabase()
        .rpc('touch_room_owner', { p_room_id: roomId })
        .then(
          () => undefined,
          () => undefined,
        );
    };

    beat();

    const timer = setInterval(beat, OWNER_HEARTBEAT_MS);

    return () => clearInterval(timer);
  }, [isOwner, connected, roomId, resyncToken]);

  // 2) 방장 부재 감지 → 승계 요청
  const ownerAbsent = !isOwner && connected && onlineIds.has(meId) && !onlineIds.has(ownerId);

  useEffect(() => {
    if (!ownerAbsent) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const attempt = async () => {
      const { members: latestMembers, onlineIds: latestOnline } = latestRef.current;

      if (pickSuccessor({ members: latestMembers, onlineIds: latestOnline, ownerId }) === meId) {
        try {
          const { data, error } = await getSupabase().rpc('claim_room_ownership', {
            p_room_id: roomId,
            p_old_owner: ownerId,
          });

          if (cancelled) return;

          if (!error && data) {
            await syncRoom();

            return;
          }
        } catch {
          if (cancelled) return;
        }
      }

      // 서버의 heartbeat 만료가 Presence 이탈보다 늦을 수 있다. 방장이 계속 없으면 다시 시도한다
      timer = setTimeout(attempt, CLAIM_RETRY_MS);
    };

    timer = setTimeout(attempt, OWNER_GRACE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ownerAbsent, ownerId, meId, roomId, syncRoom]);

  // 3) 마운트 이후 방장이 바뀌면 전원에게 알린다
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
