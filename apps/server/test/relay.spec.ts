/**
 * 릴레이 통합 테스트 — 서버를 임시 포트로 띄우고 가짜 Supabase(test/support/fake-supabase.ts)를 붙여 ws 클라이언트로 확인한다.
 */
import { RELAY_CLOSE_CODE, RELAY_MAX_FRAME_BYTES, RELAY_MAX_MSG_FRAME_BYTES } from '@baduk-coach/contracts';
import { connect, ORIGIN, sleep, type TestClient } from '@test/support/client';
import { PUBLISHABLE_KEY, startFakeSupabase, type FakeSupabase } from '@test/support/fake-supabase';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

import { createRelay, type Relay, type RelayOptions } from '@/relay';
import { createSupabaseGateway } from '@/supabase';

const ROOM_A = '11111111-1111-4111-8111-111111111111';
const ROOM_B = '22222222-2222-4222-8222-222222222222';
const ALICE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BOB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const CAROL = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

let supabase: FakeSupabase;
let relay: Relay | null;
let baseUrl: string;
let clients: TestClient[];

type Overrides = Omit<Partial<RelayOptions>, 'config'> & { config?: Partial<RelayOptions['config']> };

async function startRelay(overrides: Overrides = {}): Promise<void> {
  const { config, ...rest } = overrides;

  relay = createRelay({
    config: {
      host: '127.0.0.1',
      port: 0,
      allowedOrigins: new Set([ORIGIN]),
      maxConnections: 100,
      recheckIntervalMs: 60_000,
      ...config,
    },
    gateway: createSupabaseGateway({ supabaseUrl: supabase.url, publishableKey: PUBLISHABLE_KEY, timeoutMs: 300 }),
    version: 'test-version',
    ...rest,
  });

  const { port } = await relay.listen();

  baseUrl = `127.0.0.1:${port}`;
}

async function open(origin?: string | null): Promise<TestClient> {
  const client = await connect(`ws://${baseUrl}/cursor`, origin);

  clients.push(client);

  return client;
}

/** 연결해 join 하고 ready 를 받는다 */
async function joined(room: string, token: string): Promise<{ client: TestClient; peers: unknown }> {
  const client = await open();

  client.join(room, token);

  const ready = await client.nextOfType('ready');

  return { client, peers: ready.peers };
}

beforeEach(async () => {
  clients = [];
  relay = null;
  supabase = await startFakeSupabase();
  supabase.users.set('token-alice', ALICE);
  supabase.users.set('token-alice-2', ALICE);
  supabase.users.set('token-bob', BOB);
  supabase.users.set('token-carol', CAROL);

  for (const user of [ALICE, BOB, CAROL]) {
    supabase.members.add(`${ROOM_A}:${user}`);
    supabase.members.add(`${ROOM_B}:${user}`);
  }
});

afterEach(async () => {
  for (const client of clients) client.ws.terminate();
  await relay?.shutdown();
  await supabase.close();
});

describe('join → ready, msg 전달', () => {
  beforeEach(() => startRelay());

  it('정상 join 이면 ready 를 받고, 두 사용자 사이에 msg 가 오간다', async () => {
    const alice = await joined(ROOM_A, 'token-alice');
    const bob = await joined(ROOM_A, 'token-bob');

    expect(alice.peers).toEqual([]);
    expect(bob.peers).toEqual([ALICE]);
    expect(await alice.client.nextOfType('peers')).toEqual({ t: 'peers', ids: [BOB] });

    const frame = '{"t":"msg","e":"cursor","p":{"x":0.25,"y":0.5,"u":"alice"}}';

    alice.client.send(frame);
    expect(await bob.client.nextOfType('msg')).toEqual({ t: 'msg', e: 'cursor', p: { x: 0.25, y: 0.5, u: 'alice' } });
    // 받은 프레임을 바이트 그대로 전달한다
    expect(bob.client.raw.at(-1)).toBe(frame);

    bob.client.send({ t: 'msg', e: 'cursor', p: 'from-bob' });
    expect((await alice.client.nextOfType('msg')).p).toBe('from-bob');
  });

  it('보낸 연결에는 되돌아오지 않고 다른 방으로 새지 않는다. 같은 사용자의 다른 연결에는 간다', async () => {
    const alice = await joined(ROOM_A, 'token-alice');
    const alice2 = await joined(ROOM_A, 'token-alice-2');
    const bob = await joined(ROOM_A, 'token-bob');
    const carol = await joined(ROOM_B, 'token-carol');

    alice.client.send({ t: 'msg', e: 'cursor', p: 1 });

    await bob.client.nextOfType('msg');
    await alice2.client.nextOfType('msg');
    await sleep(100);
    expect(alice.client.frames.filter((f) => f.t === 'msg')).toEqual([]);
    expect(carol.client.frames.filter((f) => f.t === 'msg')).toEqual([]);
  });

  it('ping 에 pong 으로 답한다(join 전에도)', async () => {
    const client = await open();

    client.send({ t: 'ping' });
    expect(await client.nextOfType('pong')).toEqual({ t: 'pong' });

    const alice = await joined(ROOM_A, 'token-alice');

    alice.client.send({ t: 'ping' });
    expect(await alice.client.nextOfType('pong')).toEqual({ t: 'pong' });
  });

  it('토큰을 URL 에 넣지 않는다', async () => {
    await joined(ROOM_A, 'token-alice');
    expect(supabase.requests.some((url) => url.includes('token-alice'))).toBe(false);
    expect(supabase.requests).toContain(
      `/rest/v1/room_members?select=user_id&room_id=eq.${ROOM_A}&user_id=eq.${ALICE}&limit=1`,
    );
  });
});

describe('peers', () => {
  beforeEach(() => startRelay());

  it('입장·퇴장 때 갱신하고 자기 자신을 빼며 같은 사용자의 여러 연결은 한 번만 센다', async () => {
    const alice1 = await joined(ROOM_A, 'token-alice');
    const alice2 = await joined(ROOM_A, 'token-alice-2');

    // 같은 사용자의 두 번째 연결: 자기 자신은 peers 에 없다
    expect(alice2.peers).toEqual([]);

    const bob = await joined(ROOM_A, 'token-bob');

    expect(bob.peers).toEqual([ALICE]);
    expect((await alice1.client.nextOfType('peers')).ids).toEqual([BOB]);
    expect((await alice2.client.nextOfType('peers')).ids).toEqual([BOB]);

    const carol = await joined(ROOM_A, 'token-carol');

    expect(carol.peers).toEqual([ALICE, BOB]);
    expect((await bob.client.nextOfType('peers')).ids).toEqual([ALICE, CAROL]);
    expect((await alice1.client.nextOfType('peers')).ids).toEqual([BOB, CAROL]);

    // alice 의 연결 하나만 나가면 사용자 구성이 그대로라 알리지 않는다
    alice1.client.close();
    await alice1.client.closed;
    await sleep(100);
    expect(bob.client.frames.filter((f) => f.t === 'peers')).toEqual([]);

    // alice 의 마지막 연결이 나가면 알린다
    alice2.client.close();
    expect((await bob.client.nextOfType('peers')).ids).toEqual([CAROL]);
    expect((await carol.client.nextOfType('peers', 2000)).ids).toEqual([BOB]);
  });

  it('/healthz 가 연결 수·방 수를 센다', async () => {
    await joined(ROOM_A, 'token-alice');
    await joined(ROOM_B, 'token-bob');
    await open();

    const response = await fetch(`http://${baseUrl}/healthz`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, version: 'test-version', connections: 3, rooms: 2 });
  });
});

describe('거절', () => {
  it('잘못된 토큰은 4401', async () => {
    await startRelay();

    const client = await open();

    client.join(ROOM_A, 'token-unknown');
    expect((await client.closed).code).toBe(RELAY_CLOSE_CODE.UNAUTHORIZED);
  });

  it('방 멤버가 아니면 4403', async () => {
    await startRelay();
    supabase.members.delete(`${ROOM_A}:${BOB}`);

    const client = await open();

    client.join(ROOM_A, 'token-bob');
    expect((await client.closed).code).toBe(RELAY_CLOSE_CODE.FORBIDDEN);
  });

  it('join 이 제시간에 오지 않으면 4408', async () => {
    await startRelay({ joinTimeoutMs: 150 });

    const client = await open();

    expect((await client.closed).code).toBe(RELAY_CLOSE_CODE.JOIN_TIMEOUT);
  });

  it('ready 전 msg 는 4400(join 전·인증 중 모두)', async () => {
    await startRelay();

    const before = await open();

    before.send({ t: 'msg', e: 'cursor', p: 1 });
    expect((await before.closed).code).toBe(RELAY_CLOSE_CODE.PROTOCOL_ERROR);

    supabase.mode = 'hang';

    const pending = await open();

    pending.join(ROOM_A, 'token-alice');
    await sleep(50);
    pending.send({ t: 'msg', e: 'cursor', p: 1 });
    expect((await pending.closed).code).toBe(RELAY_CLOSE_CODE.PROTOCOL_ERROR);
  });

  it('형식 오류는 4400', async () => {
    await startRelay();

    const frames: (string | Buffer)[] = [
      'not json',
      '[]',
      '{"t":"hello"}',
      JSON.stringify({ t: 'join', room: 'not-a-uuid', token: 'token-alice' }),
      JSON.stringify({ t: 'join', room: `${ROOM_A}&user_id=eq.x`, token: 'token-alice' }),
      Buffer.from('{"t":"ping"}'), // 바이너리 프레임
    ];

    for (const frame of frames) {
      const client = await open();

      if (typeof frame === 'string') client.send(frame);
      else client.ws.send(frame, { binary: true });
      expect((await client.closed).code, String(frame)).toBe(RELAY_CLOSE_CODE.PROTOCOL_ERROR);
    }

    // ready 이후의 잘못된 이벤트 이름·두 번째 join
    const alice = await joined(ROOM_A, 'token-alice');

    alice.client.send({ t: 'msg', e: 'Bad-Name', p: 1 });
    expect((await alice.client.closed).code).toBe(RELAY_CLOSE_CODE.PROTOCOL_ERROR);

    const bob = await joined(ROOM_A, 'token-bob');

    bob.client.join(ROOM_A, 'token-bob');
    expect((await bob.client.closed).code).toBe(RELAY_CLOSE_CODE.PROTOCOL_ERROR);
  });

  it('msg 가 msg 상한을 넘으면 1009', async () => {
    await startRelay();

    const alice = await joined(ROOM_A, 'token-alice');
    const bob = await joined(ROOM_A, 'token-bob');
    const head = '{"t":"msg","e":"cursor","p":"';
    const frame = `${head}${'x'.repeat(RELAY_MAX_MSG_FRAME_BYTES - head.length - 1)}"}`;

    // 전체 프레임 상한보다는 작다 — ws 가 아니라 릴레이가 msg 상한으로 거절한다
    expect(Buffer.byteLength(frame)).toBe(RELAY_MAX_MSG_FRAME_BYTES + 1);
    expect(Buffer.byteLength(frame)).toBeLessThan(RELAY_MAX_FRAME_BYTES);
    alice.client.send(frame);
    expect((await alice.client.closed).code).toBe(RELAY_CLOSE_CODE.MESSAGE_TOO_BIG);
    await sleep(100);
    expect(bob.client.frames.filter((f) => f.t === 'msg')).toEqual([]);
  });

  it('msg 상한 크기의 msg 까지는 통과한다', async () => {
    await startRelay();

    const alice = await joined(ROOM_A, 'token-alice');
    const bob = await joined(ROOM_A, 'token-bob');
    const head = '{"t":"msg","e":"cursor","p":"';
    const frame = `${head}${'x'.repeat(RELAY_MAX_MSG_FRAME_BYTES - head.length - 2)}"}`;

    expect(Buffer.byteLength(frame)).toBe(RELAY_MAX_MSG_FRAME_BYTES);
    alice.client.send(frame);
    expect(await bob.client.nextOfType('msg')).toBeTruthy();
  });

  it('긴 토큰(약 3KB)을 실은 join 도 통과한다', async () => {
    await startRelay();

    // 소셜 로그인 사용자의 access token 은 user_metadata 때문에 msg 상한(2048)을 넘기 쉽다
    const token = `token-long-${'x'.repeat(3000)}`;

    supabase.users.set(token, ALICE);

    const alice = await joined(ROOM_A, token);

    expect(JSON.stringify({ t: 'join', room: ROOM_A, token }).length).toBeGreaterThan(RELAY_MAX_MSG_FRAME_BYTES);
    expect(alice.peers).toEqual([]);
  });

  it('어떤 프레임이든 전체 상한을 넘으면 1009', async () => {
    await startRelay();

    const client = await open();

    client.join(ROOM_A, 'x'.repeat(RELAY_MAX_FRAME_BYTES));
    expect((await client.closed).code).toBe(RELAY_CLOSE_CODE.MESSAGE_TOO_BIG);
    // 인증까지 가지 않는다
    expect(supabase.calls.user).toBe(0);
  });

  it('허용되지 않은 Origin·Origin 없음·다른 경로는 업그레이드를 거절한다', async () => {
    await startRelay();

    await expect(open('https://evil.example.com')).rejects.toMatchObject({ status: 403 });
    await expect(open(null)).rejects.toMatchObject({ status: 403 });
    await expect(connect(`ws://${baseUrl}/other`)).rejects.toMatchObject({ status: 404 });
    expect(relay?.stats().connections).toBe(0);
  });

  it('서버 전체 연결 수를 넘으면 4429', async () => {
    await startRelay({ config: { maxConnections: 2 } });
    await open();
    await open();

    const third = await open();

    expect((await third.closed).code).toBe(RELAY_CLOSE_CODE.TOO_MANY_CONNECTIONS);
  });

  it('방 안의 같은 사용자 연결이 4개를 넘으면 4429', async () => {
    await startRelay();

    for (let i = 0; i < 4; i++) await joined(ROOM_A, 'token-alice');

    const fifth = await open();

    fifth.join(ROOM_A, 'token-alice');
    expect((await fifth.closed).code).toBe(RELAY_CLOSE_CODE.TOO_MANY_CONNECTIONS);
    // 다른 방에는 들어갈 수 있다
    await joined(ROOM_B, 'token-alice');
  });

  it('방당 연결이 16개를 넘으면 4429', async () => {
    await startRelay();

    const users = Array.from({ length: 5 }, (_, i) => `dddddddd-dddd-4ddd-8ddd-${String(i).padStart(12, '0')}`);

    users.forEach((user, i) => {
      supabase.users.set(`token-d${i}`, user);
      supabase.members.add(`${ROOM_A}:${user}`);
    });

    for (let i = 0; i < 16; i++) await joined(ROOM_A, `token-d${i % 4}`);

    const extra = await open();

    extra.join(ROOM_A, 'token-d4');
    expect((await extra.closed).code).toBe(RELAY_CLOSE_CODE.TOO_MANY_CONNECTIONS);
  });
});

describe('Supabase 장애', () => {
  it('새 join 은 1013 으로 거절한다(5xx·연결 실패·타임아웃)', async () => {
    await startRelay();

    for (const mode of ['down', 'offline', 'hang'] as const) {
      supabase.mode = mode;

      const client = await open();

      client.join(ROOM_A, 'token-alice');
      expect((await client.closed).code, mode).toBe(RELAY_CLOSE_CODE.TRY_AGAIN_LATER);
    }
  });

  it('멤버 확인 단계에서만 실패해도 1013', async () => {
    await startRelay();

    supabase.membersDown = true;

    const client = await open();

    client.join(ROOM_A, 'token-alice');
    expect((await client.closed).code).toBe(RELAY_CLOSE_CODE.TRY_AGAIN_LATER);
    expect(supabase.calls).toEqual({ user: 1, members: 1 });
  });
});

describe('재확인', () => {
  beforeEach(() => startRelay({ config: { recheckIntervalMs: 100 } }));

  it('멤버가 아니게 되면 4403 으로 닫고 남은 사람에게 peers 를 알린다', async () => {
    const alice = await joined(ROOM_A, 'token-alice');
    const bob = await joined(ROOM_A, 'token-bob');

    await alice.client.nextOfType('peers');
    supabase.members.delete(`${ROOM_A}:${BOB}`);
    expect((await bob.client.closed).code).toBe(RELAY_CLOSE_CODE.FORBIDDEN);
    expect((await alice.client.nextOfType('peers')).ids).toEqual([]);
  });

  it('토큰이 만료되면 4401', async () => {
    const alice = await joined(ROOM_A, 'token-alice');

    supabase.users.delete('token-alice');
    expect((await alice.client.closed).code).toBe(RELAY_CLOSE_CODE.UNAUTHORIZED);
  });

  it('재확인 중 Supabase 장애면 연결을 유지하고 msg 도 계속 오간다', async () => {
    const alice = await joined(ROOM_A, 'token-alice');
    const bob = await joined(ROOM_A, 'token-bob');
    const before = supabase.calls.members;

    supabase.mode = 'down';
    await sleep(500);
    // 재확인이 실제로 여러 번 돌았다
    expect(supabase.calls.members - before).toBeGreaterThanOrEqual(4);
    expect(alice.client.ws.readyState).toBe(WebSocket.OPEN);
    expect(bob.client.ws.readyState).toBe(WebSocket.OPEN);

    alice.client.send({ t: 'msg', e: 'cursor', p: 'still-here' });
    expect((await bob.client.nextOfType('msg')).p).toBe('still-here');

    // 복구된 뒤 멤버가 아니면 닫힌다
    supabase.mode = 'ok';
    supabase.members.delete(`${ROOM_A}:${ALICE}`);
    expect((await alice.client.closed).code).toBe(RELAY_CLOSE_CODE.FORBIDDEN);
  });
});

describe('레이트 리밋', () => {
  beforeEach(() => startRelay());

  it('초과분은 조용히 버리고 연결은 유지한다', async () => {
    const alice = await joined(ROOM_A, 'token-alice');
    const bob = await joined(ROOM_A, 'token-bob');

    for (let i = 0; i < 300; i++) alice.client.send({ t: 'msg', e: 'cursor', p: i });
    alice.client.send({ t: 'ping' });
    await alice.client.nextOfType('pong');
    await sleep(100);

    const received = bob.client.frames.filter((f) => f.t === 'msg').length;

    // 버킷 80 + 보내는 동안 보충된 몇 건
    expect(received).toBeGreaterThanOrEqual(80);
    expect(received).toBeLessThan(120);
    expect(alice.client.ws.readyState).toBe(WebSocket.OPEN);

    // 보충되면 다시 전달된다
    bob.client.frames.length = 0;
    await sleep(100);
    alice.client.send({ t: 'msg', e: 'cursor', p: 'after' });
    expect((await bob.client.nextOfType('msg')).p).toBe('after');
  });
});

describe('HTTP·종료', () => {
  beforeEach(() => startRelay());

  it('/healthz 는 200, 그 밖의 경로는 404', async () => {
    const health = await fetch(`http://${baseUrl}/healthz`);

    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, version: 'test-version', connections: 0, rooms: 0 });
    expect((await fetch(`http://${baseUrl}/`)).status).toBe(404);
    expect((await fetch(`http://${baseUrl}/cursor`)).status).toBe(404);
    expect((await fetch(`http://${baseUrl}/healthz`, { method: 'POST' })).status).toBe(405);
  });

  it('종료하면 모든 소켓을 1001 로 닫고 새 연결을 받지 않는다', async () => {
    const alice = await joined(ROOM_A, 'token-alice');
    const pending = await open();

    await relay?.shutdown();
    expect((await alice.client.closed).code).toBe(RELAY_CLOSE_CODE.GOING_AWAY);
    expect((await pending.closed).code).toBe(RELAY_CLOSE_CODE.GOING_AWAY);
    await expect(open()).rejects.toBeTruthy();
  });

  it('ws ping 에 답하지 않는 연결을 정리한다', async () => {
    await relay?.shutdown();
    await startRelay({ pingIntervalMs: 50 });

    const alive = await joined(ROOM_A, 'token-alice');
    const dead = await joined(ROOM_A, 'token-bob');

    // ws 클라이언트는 ping 에 자동으로 pong 한다. 소켓을 멈춰 응답하지 못하게 한다
    (dead.client.ws as unknown as { _socket: { pause(): void } })._socket.pause();
    expect((await alive.client.nextOfType('peers', 2000)).ids).toEqual([BOB]);
    expect((await alive.client.nextOfType('peers', 2000)).ids).toEqual([]);
    expect(alive.client.ws.readyState).toBe(WebSocket.OPEN);
  });
});
