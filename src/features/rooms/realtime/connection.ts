/** 사용자에게 보여 주는 연결 상태 */
export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline';

/** 채널 subscribe 콜백이 알려 주는 상태. 구독 전에는 'idle' */
export type ChannelStatus = 'idle' | 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

/**
 * 브라우저 온라인 여부 · 채널 상태 · 연결 이력을 사용자용 연결 상태 하나로 합친다.
 * 오프라인이 최우선이다 — 채널 상태는 네트워크가 끊긴 뒤에도 한동안 SUBSCRIBED 로 남아 있을 수 있다.
 */
export function resolveConnection({
  online,
  channelStatus,
  everConnected,
}: {
  online: boolean;
  channelStatus: ChannelStatus;
  everConnected: boolean;
}): ConnectionStatus {
  if (!online) return 'offline';
  if (channelStatus === 'SUBSCRIBED') return 'connected';
  if (channelStatus === 'idle') return everConnected ? 'reconnecting' : 'connecting';

  return 'reconnecting';
}
