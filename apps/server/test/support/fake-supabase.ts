/**
 * 가짜 Supabase HTTP 서버 — 릴레이가 부르는 두 엔드포인트만 흉내 낸다.
 *
 * - `GET /auth/v1/user`: users 에 있는 토큰이면 200 `{ id }`, 없으면 401.
 * - `GET /rest/v1/room_members?select=user_id&room_id=eq.<room>&user_id=eq.<uid>&limit=1`: 토큰의 사용자가 그 방의 멤버일 때만
 *   행이 보인다(RLS "멤버 목록 조회"와 같은 규칙). 토큰이 없으면 401.
 * - mode 로 장애를 흉내 낸다: `down`(503), `offline`(응답 없이 연결 끊기), `hang`(응답하지 않음 — 타임아웃).
 *   membersDown 이면 room_members 만 503 이다(user 확인은 통과하고 멤버 확인에서 실패).
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const PUBLISHABLE_KEY = 'sb_publishable_test';

export type FakeMode = 'ok' | 'down' | 'offline' | 'hang';

export interface FakeSupabase {
  url: string;
  /** token → user id */
  users: Map<string, string>;
  /** `${room}:${userId}` */
  members: Set<string>;
  mode: FakeMode;
  membersDown: boolean;
  calls: { user: number; members: number };
  /** 받은 요청 URL(쿼리 포함). 토큰이 URL 에 새지 않는지 확인용 */
  requests: string[];
  close(): Promise<void>;
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

export async function startFakeSupabase(): Promise<FakeSupabase> {
  const fake: Omit<FakeSupabase, 'url' | 'close'> = {
    users: new Map(),
    members: new Set(),
    mode: 'ok',
    membersDown: false,
    calls: { user: 0, members: 0 },
    requests: [],
  };
  const hanging = new Set<ServerResponse>();

  function handle(req: IncomingMessage, res: ServerResponse): void {
    const url = new URL(req.url ?? '/', 'http://fake');

    fake.requests.push(req.url ?? '');

    if (url.pathname === '/auth/v1/user') fake.calls.user++;
    else if (url.pathname === '/rest/v1/room_members') fake.calls.members++;

    if (fake.mode === 'down') return json(res, 503, { message: 'down' });
    if (fake.mode === 'offline') return void req.socket.destroy();

    if (fake.mode === 'hang') {
      hanging.add(res);

      return;
    }

    if (req.headers.apikey !== PUBLISHABLE_KEY) return json(res, 400, { message: 'bad apikey' });

    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? '';
    const userId = fake.users.get(token);

    if (!userId) return json(res, 401, { message: 'invalid JWT' });

    if (url.pathname === '/auth/v1/user') return json(res, 200, { id: userId, aud: 'authenticated' });

    if (url.pathname === '/rest/v1/room_members') {
      if (fake.membersDown) return json(res, 503, { message: 'down' });

      const room = url.searchParams.get('room_id')?.replace(/^eq\./, '') ?? '';
      const target = url.searchParams.get('user_id')?.replace(/^eq\./, '') ?? '';
      // RLS: 요청한 사용자가 그 방의 멤버일 때만 그 방의 행이 보인다
      const visible = fake.members.has(`${room}:${userId}`) && fake.members.has(`${room}:${target}`);

      return json(res, 200, visible ? [{ user_id: target }] : []);
    }

    json(res, 404, { message: 'not found' });
  }

  const server = createServer(handle);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const { port } = server.address() as AddressInfo;

  return Object.assign(fake, {
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        for (const res of hanging) res.destroy();
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  });
}
