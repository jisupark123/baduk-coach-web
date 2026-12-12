'use client';

import { createContext, useEffect, useMemo, type ReactNode } from 'react';

import { createFailoverCursorTransport, otherOnlineIds } from '@/features/rooms/realtime/cursor-failover';
import { createConfiguredRelayTransport, type RelayCursorTransport } from '@/features/rooms/realtime/cursor-relay';
import { createSupabaseCursorTransport, type CursorTransport } from '@/features/rooms/realtime/cursor-transport';
import { useRoomChannel } from '@/features/rooms/realtime/RoomChannelProvider';
import { getSupabase } from '@/shared/lib/supabase/client';

/** 컨텍스트 값. 통로가 아직 없으면 null 이라 "프로바이더 밖"과 구분하려고 한 번 감싼다 */
export const CursorTransportContext = createContext<{ transport: CursorTransport | null } | null>(null);

/** 릴레이 서버 주소. 빌드 때 박히므로 `process.env.NEXT_PUBLIC_…` 를 그대로 적어야 한다 */
const RELAY_URL = process.env.NEXT_PUBLIC_CURSOR_RELAY_URL;

/**
 * 릴레이에 연결할 때마다 지금 세션의 토큰을 읽는다. 만료가 가까우면 supabase-js 가 갱신해서 돌려준다.
 *
 * 세션의 사용자가 이 화면의 나(`meId`)와 다르면(다른 탭에서 계정을 바꿈) null — 남의 이름으로 붙지 않는다.
 * 화면이 새 사용자로 다시 그려지면 그 `meId` 로 통로를 새로 만든다.
 */
async function readAccessToken(meId: string): Promise<string | null> {
  const { data } = await getSupabase().auth.getSession();

  return data.session?.user.id === meId ? data.session.access_token : null;
}

/**
 * 방 화면의 커서 통로를 **여기 한 곳에서만** 만든다. 릴레이는 실제 소켓을 가지므로 훅마다 만들면 연결이 겹친다.
 *
 * - 릴레이 주소(`NEXT_PUBLIC_CURSOR_RELAY_URL`)가 없으면 Supabase 통로만 쓴다 — 릴레이 연결을 아예 만들지 않는다.
 * - 있으면 릴레이 + Supabase 를 묶은 자동 전환 통로를 쓴다 (`createFailoverCursorTransport`).
 *
 * `RoomChannelProvider` 안에 둔다. 방 · 접속자 · Supabase 채널을 거기서 읽는다.
 */
export function CursorTransportProvider({ children }: { children: ReactNode }) {
  const { roomId, meId, channel, onlineIds } = useRoomChannel();

  // 만들기만 하고 연결은 effect 에서 시작한다. 주소가 없으면 null — 릴레이 연결을 아예 만들지 않는다
  const relay = useMemo<RelayCursorTransport | null>(
    () => createConfiguredRelayTransport(RELAY_URL, { roomId, getToken: () => readAccessToken(meId) }),
    [roomId, meId],
  );

  useEffect(() => {
    relay?.start();

    return () => relay?.close();
  }, [relay]);

  const supabase = useMemo(() => (channel ? createSupabaseCursorTransport(channel) : null), [channel]);
  const failover = useMemo(
    () => (relay ? createFailoverCursorTransport({ relay, supabase }) : null),
    [relay, supabase],
  );
  const transport = failover ?? supabase;

  // 경로 선택에 쓰는 접속자를 넣어 준다. 통로 객체는 Presence 가 바뀌어도 그대로 둔다 — 새로 만들면 커서 훅의
  // 구독 · 예약 전송이 다시 걸린다. 커서는 포인터 이벤트에서만 보내므로 이 effect 가 돌기 전에 보낼 일은 없다
  useEffect(() => {
    failover?.setOthers(otherOnlineIds(onlineIds, meId));
  }, [failover, onlineIds, meId]);

  const value = useMemo(() => ({ transport }), [transport]);

  return <CursorTransportContext.Provider value={value}>{children}</CursorTransportContext.Provider>;
}
