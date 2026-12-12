'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { resolveConnection, type ChannelStatus, type ConnectionStatus } from '@/features/rooms/realtime/connection';
import { useSafeRefresh } from '@/features/rooms/realtime/useSafeRefresh';
import { roomTopic } from '@/features/rooms/types';
import { getSupabase } from '@/shared/lib/supabase/client';

type RoomChannelValue = {
  /** 이 채널의 방 */
  roomId: string;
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
  /** 브라우저 온라인 여부와 채널 상태를 합친 연결 상태 */
  connection: ConnectionStatus;
  /** 채널을 새로 만들어 다시 연결한다 */
  reconnect: () => void;
};

const RoomChannelContext = createContext<RoomChannelValue | null>(null);

const CHANNEL_STATUSES: readonly string[] = ['SUBSCRIBED', 'CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'];

const subscribeOnline = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);

  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

/**
 * 직전 채널의 removeChannel 완료를 기다리는 Promise.
 *
 * `supabase.channel(topic)` 은 같은 topic 의 채널이 아직 목록에 있으면 새로 만들지 않고 그 낡은 채널을
 * 돌려준다. 목록에서는 unsubscribe 가 끝난 뒤에야 빠지므로, 재연결 · StrictMode 이중 마운트처럼
 * 같은 topic 을 곧바로 다시 만들 때는 이 Promise 를 기다려야 한다.
 */
let pendingRemoval: Promise<unknown> = Promise.resolve();

/**
 * removeChannel 을 기다리는 상한(ms). 소켓이 이미 죽었으면 보통 바로 끝나지만, 끊김을 아직 모르는 소켓에서는
 * unsubscribe 가 realtime-js 의 timeout(기본 10초)까지 걸린다. 그동안 재연결이 막히지 않게 끊는다.
 * 상한 뒤에도 낡은 채널이 목록에 남아 있으면 join 쪽이 마저 정리하고 나서 채널을 만든다.
 */
const REMOVAL_WAIT_MS = 2000;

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
  const [channelStatus, setChannelStatus] = useState<ChannelStatus>('idle');
  const [everConnected, setEverConnected] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const safeRefresh = useSafeRefresh();

  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

  const requestResync = useCallback(() => {
    setResyncToken((token) => token + 1);

    // 놓친 members · join broadcast 로 참가자 목록(서버 props)도 낡았을 수 있다
    safeRefresh();
  }, [safeRefresh]);

  const reconnect = useCallback(() => setAttempt((count) => count + 1), []);

  useEffect(() => {
    const supabase = getSupabase();
    let disposed = false;
    let joined: RealtimeChannel | null = null;

    const join = async () => {
      // 직전 채널이 완전히 정리되기 전에 같은 topic 을 만들면 낡은 채널을 돌려받는다
      await pendingRemoval;

      if (disposed) return;

      // private 채널은 subscribe 전에 반드시 인증을 실어야 한다
      try {
        await supabase.realtime.setAuth();
      } catch {
        // 인증 거부 — 채널을 만들 수 없으니 연결 실패로 취급한다 (사용자가 다시 연결할 수 있다)
        if (!disposed) setChannelStatus('CHANNEL_ERROR');

        return;
      }

      if (disposed) return;

      // removeChannel 이 실패해 낡은 채널이 남아 있으면 마저 정리한다
      const stale = supabase.getChannels().find((existing) => existing.topic === `realtime:${roomTopic(roomId)}`);

      if (stale) await supabase.removeChannel(stale);

      if (disposed) return;

      // 다시 연결 · 네트워크 복구로 들어온 재시도는 소켓의 재연결 백오프(실패가 쌓이면 수 초)를 기다리지 않는다.
      // 연결이 죽어 있으면 백오프를 초기화하고 바로 붙는다
      if (attempt > 0 && !supabase.realtime.isConnected()) {
        await supabase.realtime.disconnect();

        if (disposed) return;

        supabase.realtime.connect();
      }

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
        .on('broadcast', { event: 'members' }, () => safeRefresh())
        // 새 입장 요청 · 요청 처리 → 방장 사이드바의 대기열을 다시 읽는다
        .on('broadcast', { event: 'join' }, () => safeRefresh())
        // 새 업로드 요청 · 승인 · 거부 → 방장 승인 다이얼로그를 띄우거나 닫는다.
        // 이게 없으면 방장이 새로고침해야 요청이 보인다
        .on('broadcast', { event: 'upload' }, () => safeRefresh())
        .subscribe((status) => {
          // 정리된 채널이 뒤늦게 보내는 CLOSED 등이 새 채널의 상태를 덮어쓰면 안 된다
          if (disposed || !CHANNEL_STATUSES.includes(status)) return;

          setChannelStatus(status as ChannelStatus);

          if (status !== 'SUBSCRIBED') return;

          setEverConnected(true);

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
      if (event === 'TOKEN_REFRESHED') void supabase.realtime.setAuth().catch(() => undefined);
    });

    return () => {
      disposed = true;
      subscription.unsubscribe();
      setChannel(null);
      setChannelStatus('idle');

      if (joined) {
        const removal = Promise.race([
          supabase.removeChannel(joined).catch(() => undefined),
          new Promise((resolve) => setTimeout(resolve, REMOVAL_WAIT_MS)),
        ]);

        pendingRemoval = Promise.all([pendingRemoval, removal]);
      }
    };
  }, [roomId, meId, safeRefresh, requestResync, attempt]);

  // 탭 복귀 · 네트워크 복구. 둘 다 그동안의 broadcast 를 놓쳤다고 봐야 한다
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') requestResync();
    };

    // 복구 직후의 네트워크는 불안정하다. 여기서 refresh 하면 RSC fetch 실패 시 하드 내비게이션으로 폴백할 수
    // 있다. HTTP 재동기화만 올리고 채널을 새로 만든다 — refresh 는 구독이 성립한 시점(SUBSCRIBED)에 한다
    const onOnline = () => {
      setResyncToken((token) => token + 1);
      reconnect();
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [requestResync, reconnect]);

  const connection = resolveConnection({ online, channelStatus, everConnected });

  const value = useMemo(
    () => ({ roomId, channel, onlineIds, meId, resyncToken, connection, reconnect }),
    [roomId, channel, onlineIds, meId, resyncToken, connection, reconnect],
  );

  return <RoomChannelContext.Provider value={value}>{children}</RoomChannelContext.Provider>;
}

export function useRoomChannel() {
  const value = useContext(RoomChannelContext);

  if (!value) throw new Error('useRoomChannel 은 RoomChannelProvider 안에서만 쓸 수 있습니다.');

  return value;
}
