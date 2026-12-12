import { RELAY_MAX_FRAME_BYTES, RELAY_MAX_MSG_FRAME_BYTES } from '@baduk-coach/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createConfiguredRelayTransport,
  createRelayCursorTransport,
  relayRetryDelay,
  resolveCursorRelayUrl,
  RELAY_FORBIDDEN_RETRY_MS,
  RELAY_HANDSHAKE_TIMEOUT_MS,
  RELAY_PING_INTERVAL_MS,
  RELAY_PONG_TIMEOUT_MS,
  RELAY_RETRY_MAX_MS,
  type RelayOptions,
  type RelaySocket,
} from '@/features/rooms/realtime/cursor-relay';
import { parseRelayServerFrame } from '@/features/rooms/realtime/cursor-relay-protocol';

const RELAY_URL = 'wss://relay.test/cursor';
const ROOM = '11111111-1111-1111-1111-111111111111';

/** 보낸 프레임을 쌓아 두고 서버 쪽 이벤트를 직접 쏠 수 있는 가짜 소켓 */
class FakeSocket {
  readyState = 0;
  sent: string[] = [];
  closedWith: number | undefined | null = null;
  onopen: RelaySocket['onopen'] = null;
  onmessage: RelaySocket['onmessage'] = null;
  onclose: RelaySocket['onclose'] = null;
  onerror: RelaySocket['onerror'] = null;

  readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  send(data: string) {
    this.sent.push(data);
  }

  close(code?: number) {
    this.closedWith = code;
    this.readyState = 3;
  }

  get frames(): unknown[] {
    return this.sent.map((data) => JSON.parse(data) as unknown);
  }

  open() {
    this.readyState = 1;
    this.onopen?.call(this as unknown as WebSocket, new Event('open'));
  }

  receive(data: unknown) {
    this.onmessage?.call(
      this as unknown as WebSocket,
      new MessageEvent('message', { data: typeof data === 'string' ? data : JSON.stringify(data) }),
    );
  }

  serverClose(code: number) {
    this.readyState = 3;
    this.onclose?.call(this as unknown as WebSocket, new CloseEvent('close', { code }));
  }
}

/** 토큰 읽기는 Promise 라 한 번 흘려 보내야 소켓이 만들어진다 */
const flush = () => vi.advanceTimersByTimeAsync(0);

function setup(overrides: Partial<RelayOptions> = {}) {
  const sockets: FakeSocket[] = [];
  const getToken = vi.fn<() => Promise<string | null>>(() => Promise.resolve('token-1'));
  const onlineTarget = new EventTarget();

  const transport = createRelayCursorTransport({
    url: RELAY_URL,
    roomId: ROOM,
    getToken,
    createSocket: (url) => {
      const socket = new FakeSocket(url);

      sockets.push(socket);

      return socket as unknown as RelaySocket;
    },
    onlineTarget,
    // 지터 없이 상한값을 쓴다
    random: () => 1,
    ...overrides,
  });

  transport.start();

  const last = () => sockets.at(-1)!;

  /** 연결 → 열림 → ready 까지 진행한다 */
  const ready = async (peers: string[] = []) => {
    await flush();
    last().open();
    last().receive({ t: 'ready', peers });
  };

  return { transport, sockets, last, getToken, onlineTarget, ready };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('parseRelayServerFrame', () => {
  it('정의된 프레임만 해석하고 나머지는 null 이다.', () => {
    expect(parseRelayServerFrame('{"t":"ready","peers":["a"]}')).toEqual({ t: 'ready', peers: ['a'] });
    expect(parseRelayServerFrame('{"t":"peers","ids":[]}')).toEqual({ t: 'peers', ids: [] });
    expect(parseRelayServerFrame('{"t":"msg","e":"cursor","p":{"u":"a"}}')).toEqual({
      t: 'msg',
      e: 'cursor',
      p: { u: 'a' },
    });
    expect(parseRelayServerFrame('{"t":"pong"}')).toEqual({ t: 'pong' });

    expect(parseRelayServerFrame('not json')).toBeNull();
    expect(parseRelayServerFrame('[]')).toBeNull();
    expect(parseRelayServerFrame('null')).toBeNull();
    expect(parseRelayServerFrame('{"t":"ready","peers":[1]}')).toBeNull();
    expect(parseRelayServerFrame('{"t":"peers"}')).toBeNull();
    expect(parseRelayServerFrame('{"t":"msg","e":"Cursor","p":1}')).toBeNull();
    expect(parseRelayServerFrame('{"t":"msg","e":"cursor"}')).toBeNull();
    expect(parseRelayServerFrame('{"t":"unknown"}')).toBeNull();
    expect(parseRelayServerFrame(new ArrayBuffer(4))).toBeNull();
  });
});

describe('resolveCursorRelayUrl', () => {
  it('비었거나 ws/wss 가 아니면 null 이다.', () => {
    expect(resolveCursorRelayUrl(undefined)).toBeNull();
    expect(resolveCursorRelayUrl('')).toBeNull();
    expect(resolveCursorRelayUrl('   ')).toBeNull();
    expect(resolveCursorRelayUrl('https://relay.test/cursor')).toBeNull();
    expect(resolveCursorRelayUrl('relay.test')).toBeNull();
    expect(resolveCursorRelayUrl(` ${RELAY_URL} `)).toBe(RELAY_URL);
    expect(resolveCursorRelayUrl('ws://127.0.0.1:8787/cursor')).toBe('ws://127.0.0.1:8787/cursor');
  });
});

describe('createConfiguredRelayTransport', () => {
  it('주소가 없으면 통로도 연결도 만들지 않는다.', async () => {
    const createSocket = vi.fn();
    const getToken = vi.fn(() => Promise.resolve('token'));

    expect(createConfiguredRelayTransport(undefined, { roomId: ROOM, getToken, createSocket })).toBeNull();
    expect(createConfiguredRelayTransport('', { roomId: ROOM, getToken, createSocket })).toBeNull();

    await flush();

    expect(getToken).not.toHaveBeenCalled();
    expect(createSocket).not.toHaveBeenCalled();
  });
});

describe('relayRetryDelay', () => {
  it('두 배씩 늘고 상한에서 멈추며, 지터는 절반 범위다.', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((failures) => relayRetryDelay(failures, () => 1))).toEqual([
      1000, 2000, 4000, 8000, 16_000, 30_000, 30_000,
    ]);
    expect(relayRetryDelay(0, () => 0)).toBe(500);
    expect(relayRetryDelay(20, () => 0)).toBe(RELAY_RETRY_MAX_MS / 2);
  });
});

describe('createRelayCursorTransport', () => {
  it('열리면 join 을 보내고, ready 전에는 준비되지 않아 send 를 버린다.', async () => {
    const { transport, last, getToken } = setup();

    await flush();

    expect(getToken).toHaveBeenCalledTimes(1);
    expect(last().url).toBe(RELAY_URL);

    last().open();

    expect(last().frames).toEqual([{ t: 'join', room: ROOM, token: 'token-1' }]);
    expect(transport.isReady()).toBe(false);

    transport.send('cursor', { u: 'a' });

    expect(last().frames).toHaveLength(1);

    transport.close();
  });

  it('ready 뒤에는 msg 프레임으로 보낸다. 형식이 틀린 이벤트 이름은 버린다.', async () => {
    const { transport, last, ready } = setup();

    await ready();

    expect(transport.isReady()).toBe(true);

    transport.send('cursor', { u: 'a', s: [[0.1, 0.2, 3]] });
    transport.send('Bad-Event', 1);

    expect(last().frames.slice(1)).toEqual([{ t: 'msg', e: 'cursor', p: { u: 'a', s: [[0.1, 0.2, 3]] } }]);

    transport.close();
  });

  it('msg 상한을 넘는 메시지는 보내지 않는다.', async () => {
    const { transport, last, ready } = setup();

    await ready();

    const head = JSON.stringify({ t: 'msg', e: 'cursor', p: '' }).length;

    // 상한 꼭 맞는 크기는 보내고, 1바이트라도 넘으면 버린다
    transport.send('cursor', 'x'.repeat(RELAY_MAX_MSG_FRAME_BYTES - head));
    transport.send('cursor', 'x'.repeat(RELAY_MAX_MSG_FRAME_BYTES - head + 1));

    expect(last().sent.map((data) => new TextEncoder().encode(data).length)).toEqual([
      expect.any(Number),
      RELAY_MAX_MSG_FRAME_BYTES,
    ]);

    transport.close();
  });

  it('긴 토큰(약 3KB)도 join 으로 보낸다.', async () => {
    // 소셜 로그인 사용자의 access token 은 user_metadata 때문에 msg 상한을 넘기 쉽다
    const token = `token-${'x'.repeat(3000)}`;
    const { transport, last } = setup({ getToken: () => Promise.resolve(token) });

    await flush();
    last().open();

    expect(last().frames).toEqual([{ t: 'join', room: ROOM, token }]);
    expect(last().sent[0]!.length).toBeGreaterThan(RELAY_MAX_MSG_FRAME_BYTES);

    transport.close();
  });

  it('전체 상한을 넘는 join 은 보내지 않는다.', async () => {
    const { transport, last } = setup({ getToken: () => Promise.resolve('x'.repeat(RELAY_MAX_FRAME_BYTES)) });

    await flush();
    last().open();

    expect(last().sent).toEqual([]);

    transport.close();
  });

  it('받은 msg 를 구독 핸들러에 payload 로 넘기고, 해제한 뒤와 형식 오류 프레임은 무시한다.', async () => {
    const { transport, last, ready } = setup();
    const received: unknown[] = [];
    const unsubscribe = transport.subscribe('cursor', (payload) => received.push(payload));

    await ready();

    last().receive({ t: 'msg', e: 'cursor', p: 1 });
    last().receive({ t: 'msg', e: 'cursor_leave', p: 2 });
    last().receive('{broken');
    last().receive({ t: 'msg', e: 'cursor' });
    last().receive({ t: 'msg', e: 'cursor', p: 3 });
    unsubscribe();
    last().receive({ t: 'msg', e: 'cursor', p: 4 });

    expect(received).toEqual([1, 3]);

    transport.close();
  });

  it('peers 는 ready 의 목록에서 시작해 갱신되고, 끊기면 빈 집합이다.', async () => {
    const { transport, last } = setup();

    await flush();
    last().open();

    expect(transport.peers().size).toBe(0);

    // ready 전의 peers 는 반영하지 않는다
    last().receive({ t: 'peers', ids: ['x'] });

    expect(transport.peers().size).toBe(0);

    last().receive({ t: 'ready', peers: ['a', 'b'] });

    expect([...transport.peers()]).toEqual(['a', 'b']);

    last().receive({ t: 'peers', ids: ['b', 'c'] });

    expect([...transport.peers()]).toEqual(['b', 'c']);

    last().serverClose(1001);

    expect(transport.isReady()).toBe(false);
    expect(transport.peers().size).toBe(0);

    transport.close();
  });

  it('pong 이 오면 연결을 유지하고 다음 ping 을 보낸다.', async () => {
    const { transport, sockets, last, ready } = setup();

    await ready();
    await vi.advanceTimersByTimeAsync(RELAY_PING_INTERVAL_MS);

    expect(last().frames.at(-1)).toEqual({ t: 'ping' });

    await vi.advanceTimersByTimeAsync(RELAY_PONG_TIMEOUT_MS - 1);
    last().receive({ t: 'pong' });
    await vi.advanceTimersByTimeAsync(RELAY_PONG_TIMEOUT_MS);

    expect(transport.isReady()).toBe(true);
    expect(sockets).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(RELAY_PING_INTERVAL_MS - RELAY_PONG_TIMEOUT_MS);

    expect(last().frames.filter((frame) => (frame as { t: string }).t === 'ping')).toHaveLength(2);

    transport.close();
  });

  it('pong 이 제시간에 오지 않으면 소켓을 닫고 재연결을 예약한다.', async () => {
    const { transport, sockets, ready } = setup();

    await ready(['a']);

    const first = sockets[0]!;

    await vi.advanceTimersByTimeAsync(RELAY_PING_INTERVAL_MS + RELAY_PONG_TIMEOUT_MS);

    expect(first.closedWith).toBe(1000);
    expect(first.onmessage).toBeNull();
    expect(transport.isReady()).toBe(false);
    expect(transport.peers().size).toBe(0);
    expect(sockets).toHaveLength(1);

    // 첫 실패의 대기(1초) 뒤 다시 붙는다
    await vi.advanceTimersByTimeAsync(1000);

    expect(sockets).toHaveLength(2);

    transport.close();
  });

  it('ready 가 오지 않으면 일정 시간 뒤 포기하고 다시 연결한다.', async () => {
    const { transport, sockets } = setup();

    await flush();
    sockets[0]!.open();
    await vi.advanceTimersByTimeAsync(RELAY_HANDSHAKE_TIMEOUT_MS);

    expect(sockets[0]!.closedWith).toBe(1000);

    await vi.advanceTimersByTimeAsync(1000);

    expect(sockets).toHaveLength(2);

    transport.close();
  });

  it('재연결 대기는 실패할 때마다 늘고 상한에서 멈추며, ready 가 되면 처음으로 돌아간다.', async () => {
    const { transport, sockets, last } = setup();

    await flush();

    const waits: number[] = [];

    // 연결 직후 서버가 닫는 일을 반복하며 다음 소켓이 생길 때까지 걸린 시간을 잰다
    for (let i = 0; i < 7; i += 1) {
      const count = sockets.length;

      last().serverClose(1013);

      let waited = 0;

      while (sockets.length === count) {
        await vi.advanceTimersByTimeAsync(500);
        waited += 500;
      }

      waits.push(waited);
    }

    expect(waits).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]);

    last().open();
    last().receive({ t: 'ready', peers: [] });
    last().serverClose(1001);

    const count = sockets.length;

    await vi.advanceTimersByTimeAsync(999);

    expect(sockets).toHaveLength(count);

    await vi.advanceTimersByTimeAsync(1);

    expect(sockets).toHaveLength(count + 1);

    transport.close();
  });

  it('4401 이면 바로 세션을 새로 읽어 다시 붙고, 거듭되면 백오프한다.', async () => {
    const { transport, sockets, last, getToken } = setup();

    // 첫 연결은 만들 때 이미 'token-1' 을 읽었다. 다시 읽으면 갱신된 토큰이 나온다
    getToken.mockResolvedValueOnce('token-2');

    await flush();
    last().open();
    last().serverClose(4401);
    await flush();

    expect(getToken).toHaveBeenCalledTimes(2);
    expect(sockets).toHaveLength(2);

    last().open();

    expect(last().frames).toEqual([{ t: 'join', room: ROOM, token: 'token-2' }]);

    last().serverClose(4401);
    await flush();

    expect(sockets).toHaveLength(2);

    // 두 번째 실패의 대기(2초)
    await vi.advanceTimersByTimeAsync(2000);

    expect(getToken).toHaveBeenCalledTimes(3);
    expect(sockets).toHaveLength(3);

    transport.close();
  });

  it('4403 이면 백오프와 관계없이 오래 기다리고, online 이벤트로도 당기지 않는다.', async () => {
    const { transport, sockets, last, onlineTarget } = setup();

    await flush();
    last().open();
    last().serverClose(4403);

    onlineTarget.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(RELAY_FORBIDDEN_RETRY_MS - 1);

    expect(sockets).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1);

    expect(sockets).toHaveLength(2);

    transport.close();
  });

  it('online 이벤트가 오면 대기를 건너뛰고 바로 다시 붙는다.', async () => {
    const { transport, sockets, last, onlineTarget } = setup();

    await flush();

    // 대기를 길게 늘려 둔다
    for (let i = 0; i < 4; i += 1) {
      last().serverClose(1006);
      await vi.advanceTimersByTimeAsync(RELAY_RETRY_MAX_MS);
    }

    last().serverClose(1006);

    const count = sockets.length;

    onlineTarget.dispatchEvent(new Event('online'));
    await flush();

    expect(sockets).toHaveLength(count + 1);

    // 이미 연결 중이면 online 이벤트로 소켓을 더 만들지 않는다
    onlineTarget.dispatchEvent(new Event('online'));
    await flush();

    expect(sockets).toHaveLength(count + 1);

    transport.close();
  });

  it('세션이 없으면 연결하지 않는다.', async () => {
    const getToken = vi.fn(() => Promise.resolve(null));
    const { transport, sockets } = setup({ getToken });

    await vi.advanceTimersByTimeAsync(RELAY_RETRY_MAX_MS * 3);

    expect(getToken.mock.calls.length).toBeGreaterThan(1);
    expect(sockets).toHaveLength(0);
    expect(transport.isReady()).toBe(false);

    transport.close();
  });

  it('close 뒤에는 타이머 · 소켓 · 리스너가 남지 않는다.', async () => {
    const { transport, sockets, last, ready, onlineTarget } = setup();
    const received: unknown[] = [];

    transport.subscribe('cursor', (payload) => received.push(payload));
    await ready(['a']);

    const socket = last();

    transport.close();

    expect(socket.closedWith).toBe(1000);
    expect(socket.onmessage).toBeNull();
    expect(socket.onclose).toBeNull();
    expect(transport.isReady()).toBe(false);
    expect(transport.peers().size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    onlineTarget.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(RELAY_FORBIDDEN_RETRY_MS);

    expect(sockets).toHaveLength(1);
  });

  it('만들기만 해서는 연결하지 않는다.', async () => {
    const createSocket = vi.fn();
    const getToken = vi.fn(() => Promise.resolve('token'));

    createRelayCursorTransport({ url: RELAY_URL, roomId: ROOM, getToken, createSocket, onlineTarget: null });
    await flush();

    expect(getToken).not.toHaveBeenCalled();
    expect(createSocket).not.toHaveBeenCalled();
  });

  it('close 뒤에 다시 start 하면 처음부터 연결한다 (StrictMode 의 effect 재실행).', async () => {
    const { transport, sockets, last } = setup();

    // 토큰을 읽는 사이에 닫았다가 다시 연다 — 소켓은 하나만 생긴다
    transport.close();
    transport.start();
    await flush();

    expect(sockets).toHaveLength(1);

    last().open();
    last().receive({ t: 'ready', peers: [] });
    transport.close();
    transport.start();
    await flush();

    expect(sockets).toHaveLength(2);
    expect(sockets[0]!.closedWith).toBe(1000);
    expect(transport.isReady()).toBe(false);

    transport.close();
  });

  it('토큰을 읽는 중에 close 하면 소켓을 만들지 않는다.', async () => {
    const { transport, sockets } = setup();

    transport.close();
    await flush();

    expect(sockets).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});
