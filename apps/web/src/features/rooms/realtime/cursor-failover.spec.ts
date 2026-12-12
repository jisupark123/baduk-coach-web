import { describe, expect, it } from 'vitest';

import {
  chooseCursorRoute,
  createFailoverCursorTransport,
  otherOnlineIds,
} from '@/features/rooms/realtime/cursor-failover';
import type { CursorTransport } from '@/features/rooms/realtime/cursor-transport';

describe('chooseCursorRoute', () => {
  const peers = new Set(['b', 'c']);

  it('릴레이가 준비되지 않았으면 Supabase 로 보낸다.', () => {
    expect(chooseCursorRoute({ relayReady: false, supabaseReady: true, others: ['b'], peers })).toBe('supabase');
  });

  it('다른 접속자 중 한 명이라도 릴레이에 없으면 Supabase 로 보낸다.', () => {
    expect(chooseCursorRoute({ relayReady: true, supabaseReady: true, others: ['b', 'd'], peers })).toBe('supabase');
  });

  it('다른 접속자 전원이 릴레이에 있으면 릴레이로 보낸다.', () => {
    expect(chooseCursorRoute({ relayReady: true, supabaseReady: true, others: ['b', 'c'], peers })).toBe('relay');
    // 릴레이에만 있는 사람(Presence 가 아직 늦은 사람)은 조건에 걸리지 않는다
    expect(chooseCursorRoute({ relayReady: true, supabaseReady: false, others: ['b'], peers })).toBe('relay');
  });

  it('다른 접속자가 없으면 릴레이 조건이 그대로 성립한다.', () => {
    expect(chooseCursorRoute({ relayReady: true, supabaseReady: true, others: [], peers: new Set() })).toBe('relay');
    expect(chooseCursorRoute({ relayReady: false, supabaseReady: true, others: [], peers: new Set() })).toBe(
      'supabase',
    );
  });

  it('릴레이를 쓸 수 없고 Supabase 도 준비되지 않았으면 버린다.', () => {
    expect(chooseCursorRoute({ relayReady: false, supabaseReady: false, others: ['b'], peers })).toBeNull();
    expect(chooseCursorRoute({ relayReady: true, supabaseReady: false, others: ['d'], peers })).toBeNull();
  });
});

describe('otherOnlineIds', () => {
  it('나를 뺀다.', () => {
    expect(otherOnlineIds(new Set(['me', 'a', 'b']), 'me')).toEqual(['a', 'b']);
    expect(otherOnlineIds(new Set(), 'me')).toEqual([]);
  });
});

/** 보낸 메시지를 쌓아 두고 수신을 직접 쏠 수 있는 가짜 통로 */
function fakeTransport(ready: boolean) {
  const sent: [string, unknown][] = [];
  const handlers = new Set<{ event: string; handler: (payload: unknown) => void }>();
  let peers: ReadonlySet<string> = new Set();

  const transport = {
    ready,
    isReady: () => transport.ready,
    send: (event: string, payload: unknown) => {
      sent.push([event, payload]);
    },
    subscribe: (event: string, handler: (payload: unknown) => void) => {
      const entry = { event, handler };

      handlers.add(entry);

      return () => {
        handlers.delete(entry);
      };
    },
    peers: () => peers,
    setPeers: (ids: string[]) => {
      peers = new Set(ids);
    },
  };

  const emit = (event: string, payload: unknown) =>
    handlers.forEach((entry) => {
      if (entry.event === event) entry.handler(payload);
    });

  return { transport, sent, emit };
}

describe('createFailoverCursorTransport', () => {
  it('두 통로 모두에서 받고, 해제하면 둘 다 끊는다.', () => {
    const relay = fakeTransport(true);
    const supabase = fakeTransport(true);
    const failover = createFailoverCursorTransport({
      relay: relay.transport,
      supabase: supabase.transport as CursorTransport,
    });
    const received: unknown[] = [];
    const unsubscribe = failover.subscribe('cursor', (payload) => received.push(payload));

    relay.emit('cursor', 1);
    supabase.emit('cursor', 2);
    supabase.emit('cursor_leave', 3);
    unsubscribe();
    relay.emit('cursor', 4);
    supabase.emit('cursor', 5);

    expect(received).toEqual([1, 2]);
  });

  it('메시지마다 한 통로로만 보내고, 접속 구성이 바뀌면 다음 메시지부터 경로를 바꾼다.', () => {
    const relay = fakeTransport(true);
    const supabase = fakeTransport(true);
    const failover = createFailoverCursorTransport({
      relay: relay.transport,
      supabase: supabase.transport as CursorTransport,
    });

    failover.setOthers(['b']);
    relay.transport.setPeers(['b']);
    failover.send('cursor', 1);

    failover.setOthers(new Set(['b', 'c']));
    failover.send('cursor', 2);

    relay.transport.setPeers(['b', 'c']);
    failover.send('cursor', 3);

    relay.transport.ready = false;
    failover.send('cursor_leave', 4);

    expect(relay.sent).toEqual([
      ['cursor', 1],
      ['cursor', 3],
    ]);
    expect(supabase.sent).toEqual([
      ['cursor', 2],
      ['cursor_leave', 4],
    ]);
  });

  it('둘 중 하나라도 준비됐으면 준비된 상태다. Supabase 채널이 아직 없어도 릴레이로 보낸다.', () => {
    const relay = fakeTransport(false);
    const failover = createFailoverCursorTransport({ relay: relay.transport, supabase: null });

    expect(failover.isReady()).toBe(false);

    failover.send('cursor', 1);
    relay.transport.ready = true;

    expect(failover.isReady()).toBe(true);

    failover.send('cursor', 2);

    expect(relay.sent).toEqual([['cursor', 2]]);

    const supabase = fakeTransport(true);
    const onlySupabase = createFailoverCursorTransport({
      relay: fakeTransport(false).transport,
      supabase: supabase.transport as CursorTransport,
    });

    onlySupabase.setOthers(['b']);

    expect(onlySupabase.isReady()).toBe(true);
  });
});
