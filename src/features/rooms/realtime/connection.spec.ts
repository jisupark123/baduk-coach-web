import { describe, expect, it } from 'vitest';

import { resolveConnection, type ChannelStatus, type ConnectionStatus } from '@/features/rooms/realtime/connection';

describe('resolveConnection — 온라인 × 채널 상태 × 연결 이력', () => {
  // [online, channelStatus, everConnected, 기대값]
  const cases: [boolean, ChannelStatus, boolean, ConnectionStatus][] = [
    // 오프라인은 채널 상태와 무관하게 최우선
    [false, 'SUBSCRIBED', true, 'offline'],
    [false, 'idle', false, 'offline'],
    [false, 'CHANNEL_ERROR', true, 'offline'],
    // 구독 성립
    [true, 'SUBSCRIBED', false, 'connected'],
    [true, 'SUBSCRIBED', true, 'connected'],
    // 아직 구독 전 — 처음이면 연결 중, 이력이 있으면 재연결 중
    [true, 'idle', false, 'connecting'],
    [true, 'idle', true, 'reconnecting'],
    // 실패 · 종료는 모두 재연결 중
    [true, 'CHANNEL_ERROR', false, 'reconnecting'],
    [true, 'TIMED_OUT', true, 'reconnecting'],
    [true, 'CLOSED', true, 'reconnecting'],
  ];

  it.each(cases)('online=%s channel=%s everConnected=%s → %s', (online, channelStatus, everConnected, expected) => {
    expect(resolveConnection({ online, channelStatus, everConnected })).toBe(expected);
  });
});
