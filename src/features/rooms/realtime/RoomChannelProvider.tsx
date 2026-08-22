'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useRouter } from 'next/navigation';

import { roomTopic } from '@/features/rooms/types';
import { getSupabase } from '@/shared/lib/supabase/client';

type RoomChannelValue = {
  /** 구독이 성립되기 전에는 null */
  channel: RealtimeChannel | null;
  /** Presence 로 확인된 현재 접속자 user_id 집합 */
  onlineIds: ReadonlySet<string>;
  /** 나 */
  meId: string;
  /**
   * "지금 서버에서 다시 읽어라" 신호. 값이 바뀔 때마다 재동기화한다.
   *
   * Broadcast 는 at-most-once 라서 구독이 성립되기 전 · 끊겨 있던 동안 · 탭이 잠들어 있던 동안
   * 날아온 이벤트가 통째로 사라진다. 그 구멍을 메우는 신호를 여기 한 곳에서만 만든다.
   */
  resyncToken: number;
};

const RoomChannelContext = createContext<RoomChannelValue | null>(null);

/**
 * 방 채널을 **여기 한 곳에서만** 만든다.
 * 훅마다 `supabase.channel()` 을 부르면 같은 topic 에 중복 구독이 생긴다.
 *
 * 채널 하나에 이벤트 이름으로 레이어를 나눈다 — 커서(broadcast) · 참가자(presence) ·
 * 수순/방 상태(DB 트리거 broadcast). 채널을 쪼개면 연결 수만 늘고 이득이 없다.
 */
export function RoomChannelProvider({ roomId, meId, children }: { roomId: string; meId: string; children: ReactNode }) {
  const [channel, setChannel] = useState<RealtimeChannel | null>(null);
  const [onlineIds, setOnlineIds] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [resyncToken, setResyncToken] = useState(0);
  const router = useRouter();

  const requestResync = useCallback(() => setResyncToken((token) => token + 1), []);

  useEffect(() => {
    const supabase = getSupabase();
    let disposed = false;
    let joined: RealtimeChannel | null = null;

    const join = async () => {
      // private 채널은 subscribe 전에 반드시 인증을 실어야 한다
      await supabase.realtime.setAuth();

      if (disposed) return;

      const next = supabase.channel(roomTopic(roomId), {
        config: {
          private: true,
          broadcast: { self: false }, // 내 커서를 되돌려받지 않는다
          presence: { key: meId },
        },
      });

      joined = next;

      next
        .on('presence', { event: 'sync' }, () => {
          // sync 는 실제 입·퇴장 없이도 상태 재조정으로 발생한다. "누가 나갔다"로 해석하지 않는다
          setOnlineIds(new Set(Object.keys(next.presenceState())));
        })
        // 멤버 승인·퇴장·추방 → 서버에서 다시 읽어 참가자 목록을 갱신한다
        .on('broadcast', { event: 'members' }, () => router.refresh())
        // 새 입장 요청 · 요청 처리 → 방장 사이드바의 대기열을 다시 읽는다
        .on('broadcast', { event: 'join' }, () => router.refresh())
        // 새 업로드 요청 · 승인 · 거부 → 방장 승인 다이얼로그를 띄우거나 닫는다.
        // 이게 없으면 방장이 새로고침해야 요청이 보인다
        .on('broadcast', { event: 'upload' }, () => router.refresh())
        .subscribe((status) => {
          if (status !== 'SUBSCRIBED') return;

          void next.track({ user_id: meId });

          // 구독이 서기 전에 들어온 수는 broadcast 로 오지 않는다. 여기서 회수한다
          requestResync();
        });

      setChannel(next);
    };

    void join();

    // 빠뜨리면 한 시간쯤 뒤에 실시간이 조용히 멈춘다
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'TOKEN_REFRESHED') void supabase.realtime.setAuth();
    });

    return () => {
      disposed = true;
      subscription.unsubscribe();
      setChannel(null);
      if (joined) void supabase.removeChannel(joined);
    };
  }, [roomId, meId, router, requestResync]);

  // 탭 복귀 · 네트워크 복구. 둘 다 그동안의 broadcast 를 놓쳤다고 봐야 한다
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestResync();
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', requestResync);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', requestResync);
    };
  }, [requestResync]);

  const value = useMemo(() => ({ channel, onlineIds, meId, resyncToken }), [channel, onlineIds, meId, resyncToken]);

  return <RoomChannelContext.Provider value={value}>{children}</RoomChannelContext.Provider>;
}

export function useRoomChannel() {
  const value = useContext(RoomChannelContext);

  if (!value) throw new Error('useRoomChannel 은 RoomChannelProvider 안에서만 쓸 수 있습니다.');

  return value;
}
