/**
 * 커서 릴레이 서버(I/O 배선) — HTTP(`/healthz`)와 WebSocket(`/cursor`)을 받아 같은 방의 연결끼리 msg 를 전달한다.
 * 프로토콜은 @baduk-coach/contracts(packages/contracts), 동작 설명은 apps/server/docs/CURSOR_RELAY.md.
 *
 * 연결의 일생:
 *   awaiting_join ─join→ authenticating ─(user·멤버 확인 통과, 방 자리 있음)→ ready ─→ closed
 *   어느 단계에서든 위반·실패면 종료 코드와 함께 닫고 closed 가 된다.
 *
 * - 저장소·상태 복구가 없다. 커서는 유실을 허용하는 레이어라 서버가 죽으면 웹이 Supabase Realtime 으로 되돌아간다.
 * - msg 는 받은 프레임 바이트를 재직렬화 없이 그대로 보낸다(메시지당 CPU 를 아낀다 — VM 이 1/8 코어다).
 * - 이미 통과한 연결은 RECHECK 주기마다 멤버 여부를 다시 확인한다. Supabase 장애면 연결을 유지한다(fail-open).
 *   새 join 은 Supabase 장애면 1013 으로 거절한다(fail-closed).
 */
import {
  RELAY_CLOSE_CODE,
  RELAY_JOIN_TIMEOUT_MS,
  RELAY_MAX_FRAME_BYTES,
  RELAY_MAX_MSG_FRAME_BYTES,
  RELAY_MSG_BURST,
  RELAY_MSG_RATE_PER_SECOND,
  RELAY_PATH,
  type RelayCloseCode,
} from '@baduk-coach/contracts';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';

import type { Config } from '@/config';
import { parseClientFrame, peersFrame, PONG_FRAME, readyFrame } from '@/frame';
import { MAX_CONNECTIONS_PER_ROOM, MAX_CONNECTIONS_PER_USER_IN_ROOM, SLOW_RECEIVER_BUFFERED_BYTES } from '@/limits';
import { silentLogger, type Logger } from '@/log';
import { TokenBucket } from '@/rate-limit';
import { RoomRegistry } from '@/rooms';
import type { AuthGateway } from '@/supabase';

export interface RelayOptions {
  config: Pick<Config, 'host' | 'port' | 'allowedOrigins' | 'maxConnections' | 'recheckIntervalMs'>;
  gateway: AuthGateway;
  /** `/healthz`가 돌려주는 빌드 버전 */
  version: string;
  logger?: Logger;
  /** join 대기 시간(ms). 테스트에서만 줄인다 */
  joinTimeoutMs?: number;
  /** 서버가 보내는 ws ping 주기(ms). 다음 주기까지 pong 이 없으면 끊는다 */
  pingIntervalMs?: number;
  /** 종료 시 1001 close 핸드셰이크를 기다리는 최대 시간(ms). 지나면 강제로 끊는다 */
  shutdownGraceMs?: number;
}

export interface RelayStats {
  /** 열린 WebSocket 연결 수(join 전 연결 포함) */
  connections: number;
  /** 연결이 하나 이상 있는 방 수 */
  rooms: number;
}

export interface Relay {
  /** 설정의 host·port 로 듣기 시작한다(port 0 이면 임시 포트). 실제 주소를 돌려준다 */
  listen(): Promise<AddressInfo>;
  /** 새 연결을 막고 모든 소켓을 1001 로 닫은 뒤 HTTP 서버를 닫는다 */
  shutdown(): Promise<void>;
  stats(): RelayStats;
}

type ConnState = 'awaiting_join' | 'authenticating' | 'ready' | 'closed';

interface Conn {
  id: number;
  ws: WebSocket;
  state: ConnState;
  openedAt: number;
  /** ws ping 에 pong 이 왔는지(생존 확인) */
  alive: boolean;
  room: string | null;
  userId: string | null;
  /** 재확인에 쓰는 사용자 토큰. 로그에 남기지 않는다 */
  token: string | null;
  bucket: TokenBucket | null;
  joinTimer: NodeJS.Timeout | null;
  recheckTimer: NodeJS.Timeout | null;
}

/** 재확인 주기에 주는 지터 비율(±). 재확인이 한꺼번에 몰리지 않게 한다 */
const RECHECK_JITTER = 0.2;

function pathOf(url: string | undefined): string {
  if (!url) return '/';

  const query = url.indexOf('?');

  return query === -1 ? url : url.slice(0, query);
}

/** 업그레이드 전 단계에서 HTTP 응답으로 거절하고 소켓을 닫는다 */
function rejectUpgrade(socket: Duplex, status: number, text: string): void {
  if (socket.writable) socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

function sendJson(res: ServerResponse, status: number, body: unknown, headOnly = false): void {
  const text = JSON.stringify(body);

  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
  });
  res.end(headOnly ? undefined : text);
}

export function createRelay(options: RelayOptions): Relay {
  const { config, gateway, version } = options;
  const log = options.logger ?? silentLogger;
  const joinTimeoutMs = options.joinTimeoutMs ?? RELAY_JOIN_TIMEOUT_MS;
  const pingIntervalMs = options.pingIntervalMs ?? 30_000;
  const shutdownGraceMs = options.shutdownGraceMs ?? 1000;

  const conns = new Set<Conn>();
  const rooms = new RoomRegistry<Conn>({
    maxConnectionsPerRoom: MAX_CONNECTIONS_PER_ROOM,
    maxConnectionsPerUser: MAX_CONNECTIONS_PER_USER_IN_ROOM,
  });
  let nextId = 1;
  let shuttingDown = false;
  let pingTimer: NodeJS.Timeout | null = null;

  const wss = new WebSocketServer({
    noServer: true,
    clientTracking: false,
    perMessageDeflate: false,
    // 모든 프레임의 상한(join 토큰이 실리는 크기). msg 는 더 작은 상한을 onMessage 에서 따로 본다
    maxPayload: RELAY_MAX_FRAME_BYTES,
  });

  // ---------------------------------------------------------------------------
  // 연결 정리
  // ---------------------------------------------------------------------------

  function clearTimers(conn: Conn): void {
    if (conn.joinTimer) clearTimeout(conn.joinTimer);
    if (conn.recheckTimer) clearTimeout(conn.recheckTimer);
    conn.joinTimer = null;
    conn.recheckTimer = null;
  }

  function sendPeerUpdates(updates: { member: Conn; ids: string[] }[]): void {
    for (const { member, ids } of updates) {
      if (member.ws.readyState === WebSocket.OPEN) member.ws.send(peersFrame(ids));
    }
  }

  /** 방에서 빼고 타이머를 멈춘다. 여러 번 불려도 된다. */
  function detach(conn: Conn): void {
    if (conn.state === 'closed') return;

    const wasReady = conn.state === 'ready';

    conn.state = 'closed';
    clearTimers(conn);

    if (wasReady && conn.room && conn.userId) sendPeerUpdates(rooms.leave(conn.room, conn.userId, conn));
  }

  function close(conn: Conn, code: RelayCloseCode, reason: string): void {
    if (conn.state === 'closed') return;

    const { state } = conn;

    detach(conn);
    log.info('close', {
      conn: conn.id,
      by: 'server',
      code,
      reason,
      state,
      user: conn.userId ?? undefined,
      room: conn.room ?? undefined,
    });
    conn.ws.close(code, reason);
  }

  // ---------------------------------------------------------------------------
  // 인증·멤버 확인
  // ---------------------------------------------------------------------------

  /** 재확인 주기 ± 지터 */
  function recheckDelay(): number {
    return config.recheckIntervalMs * (1 - RECHECK_JITTER + Math.random() * 2 * RECHECK_JITTER);
  }

  /** 멤버 여부를 다시 확인하고, 계속 붙어 있어도 되면 다음 재확인을 잡는다 */
  async function recheck(conn: Conn): Promise<void> {
    conn.recheckTimer = null;

    if (conn.state !== 'ready' || !conn.token || !conn.room || !conn.userId) return;

    const result = await gateway.checkMembership(conn.token, conn.room, conn.userId);

    if (conn.state !== 'ready') return;
    if (result.kind === 'not_member') return close(conn, RELAY_CLOSE_CODE.FORBIDDEN, 'not_member');
    if (result.kind === 'unauthorized') return close(conn, RELAY_CLOSE_CODE.UNAUTHORIZED, 'unauthorized');
    // 이미 통과한 연결은 유지한다(fail-open). 다음 주기에 다시 확인한다
    if (result.kind === 'unavailable') log.warn('recheck_unavailable', { conn: conn.id, detail: result.detail });

    conn.recheckTimer = setTimeout(() => void recheck(conn), recheckDelay());
  }

  function scheduleRecheck(conn: Conn): void {
    conn.recheckTimer = setTimeout(() => void recheck(conn), recheckDelay());
  }

  async function authenticate(conn: Conn, room: string, token: string): Promise<void> {
    // 인증 전에 빈자리가 없는 방을 일찍 거른다(Supabase 호출을 아낀다). 최종 판정은 rooms.join 이 한다
    if (rooms.canJoin(room) === 'room_full') return close(conn, RELAY_CLOSE_CODE.TOO_MANY_CONNECTIONS, 'room_full');

    const user = await gateway.getUser(token);

    if (conn.state !== 'authenticating') return;
    if (user.kind === 'unauthorized') return close(conn, RELAY_CLOSE_CODE.UNAUTHORIZED, 'unauthorized');

    if (user.kind === 'unavailable') {
      log.warn('auth_unavailable', { conn: conn.id, step: 'user', detail: user.detail });

      return close(conn, RELAY_CLOSE_CODE.TRY_AGAIN_LATER, 'unavailable');
    }

    const membership = await gateway.checkMembership(token, room, user.userId);

    if (conn.state !== 'authenticating') return;

    conn.userId = user.userId;
    conn.room = room;

    switch (membership.kind) {
      case 'not_member':
        return close(conn, RELAY_CLOSE_CODE.FORBIDDEN, 'not_member');
      case 'unauthorized':
        return close(conn, RELAY_CLOSE_CODE.UNAUTHORIZED, 'unauthorized');
      case 'unavailable':
        log.warn('auth_unavailable', { conn: conn.id, step: 'membership', detail: membership.detail });

        return close(conn, RELAY_CLOSE_CODE.TRY_AGAIN_LATER, 'unavailable');
      case 'member':
        break;
    }

    const joined = rooms.join(room, user.userId, conn);

    if (!joined.ok) return close(conn, RELAY_CLOSE_CODE.TOO_MANY_CONNECTIONS, joined.reason);

    conn.state = 'ready';
    conn.token = token;
    conn.bucket = new TokenBucket(RELAY_MSG_BURST, RELAY_MSG_RATE_PER_SECOND, performance.now());
    conn.ws.send(readyFrame(joined.peers));
    sendPeerUpdates(joined.updates);
    scheduleRecheck(conn);
    log.info('ready', { conn: conn.id, user: user.userId, room, peers: joined.peers.length });
  }

  // ---------------------------------------------------------------------------
  // 메시지
  // ---------------------------------------------------------------------------

  /** 같은 방의 다른 연결에 받은 프레임을 그대로 보낸다. 느린 수신자는 건너뛴다 */
  function broadcast(sender: Conn, data: Buffer): void {
    if (!sender.room) return;

    for (const peer of rooms.members(sender.room)) {
      if (peer === sender || peer.ws.readyState !== WebSocket.OPEN) continue;
      if (peer.ws.bufferedAmount > SLOW_RECEIVER_BUFFERED_BYTES) continue;

      peer.ws.send(data, { binary: false });
    }
  }

  function onMessage(conn: Conn, data: RawData, isBinary: boolean): void {
    if (conn.state === 'closed') return;
    if (isBinary) return close(conn, RELAY_CLOSE_CODE.PROTOCOL_ERROR, 'binary_frame');

    // binaryType 기본값(nodebuffer)이라 조각난 프레임도 Buffer 하나로 합쳐져 온다
    const buffer = data as Buffer;
    const frame = parseClientFrame(buffer.toString('utf8'));

    switch (frame.kind) {
      case 'msg':
        if (conn.state !== 'ready') return close(conn, RELAY_CLOSE_CODE.PROTOCOL_ERROR, 'msg_before_ready');
        // ws 의 maxPayload 는 join 에 맞춘 상한이라 msg 의 상한은 여기서 본다
        if (buffer.length > RELAY_MAX_MSG_FRAME_BYTES)
          return close(conn, RELAY_CLOSE_CODE.MESSAGE_TOO_BIG, 'msg_too_big');
        // 레이트 리밋을 넘은 msg 는 조용히 버린다(연결은 유지)
        if (!conn.bucket?.take(performance.now())) return;

        return broadcast(conn, buffer);
      case 'ping':
        conn.ws.send(PONG_FRAME);

        return;
      case 'join':
        if (conn.state !== 'awaiting_join') return close(conn, RELAY_CLOSE_CODE.PROTOCOL_ERROR, 'duplicate_join');
        if (conn.joinTimer) clearTimeout(conn.joinTimer);
        conn.joinTimer = null;
        conn.state = 'authenticating';
        authenticate(conn, frame.room, frame.token).catch((error: unknown) => {
          log.error('auth_error', { conn: conn.id, detail: error instanceof Error ? error.message : String(error) });
          close(conn, RELAY_CLOSE_CODE.TRY_AGAIN_LATER, 'unavailable');
        });

        return;
      case 'invalid':
        return close(conn, RELAY_CLOSE_CODE.PROTOCOL_ERROR, `bad_frame:${frame.reason}`);
    }
  }

  function onConnection(ws: WebSocket): void {
    const conn: Conn = {
      id: nextId++,
      ws,
      state: 'awaiting_join',
      openedAt: Date.now(),
      alive: true,
      room: null,
      userId: null,
      token: null,
      bucket: null,
      joinTimer: null,
      recheckTimer: null,
    };

    conns.add(conn);

    ws.on('error', (error: Error & { code?: string }) => {
      // 프레임 크기 초과(1009)·잘못된 UTF-8(1007) 등. ws 가 알맞은 코드로 닫는다
      log.warn('ws_error', { conn: conn.id, code: error.code, detail: error.message });
    });
    ws.on('close', (code: number) => {
      const { state } = conn;

      conns.delete(conn);

      if (state !== 'closed') {
        detach(conn);
        log.info('close', {
          conn: conn.id,
          by: 'client',
          code,
          state,
          user: conn.userId ?? undefined,
          room: conn.room ?? undefined,
          secs: Math.round((Date.now() - conn.openedAt) / 1000),
        });
      }
    });
    ws.on('pong', () => {
      conn.alive = true;
    });
    ws.on('message', (data, isBinary) => onMessage(conn, data, isBinary));

    if (conns.size > config.maxConnections) return close(conn, RELAY_CLOSE_CODE.TOO_MANY_CONNECTIONS, 'server_full');

    conn.joinTimer = setTimeout(() => {
      conn.joinTimer = null;
      if (conn.state === 'awaiting_join') close(conn, RELAY_CLOSE_CODE.JOIN_TIMEOUT, 'join_timeout');
    }, joinTimeoutMs);
  }

  // ---------------------------------------------------------------------------
  // HTTP
  // ---------------------------------------------------------------------------

  function stats(): RelayStats {
    return { connections: conns.size, rooms: rooms.roomCount };
  }

  function onRequest(req: IncomingMessage, res: ServerResponse): void {
    if (pathOf(req.url) !== '/healthz') return sendJson(res, 404, { ok: false, error: 'not_found' });
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return sendJson(res, 405, { ok: false, error: 'method_not_allowed' });

    sendJson(res, 200, { ok: true, version, ...stats() }, req.method === 'HEAD');
  }

  function onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    socket.on('error', () => socket.destroy());

    if (pathOf(req.url) !== RELAY_PATH) return rejectUpgrade(socket, 404, 'Not Found');
    if (shuttingDown) return rejectUpgrade(socket, 503, 'Service Unavailable');

    const { origin } = req.headers;

    if (!origin || !config.allowedOrigins.has(origin)) {
      log.warn('origin_rejected', { origin: origin ?? '(none)' });

      return rejectUpgrade(socket, 403, 'Forbidden');
    }

    wss.handleUpgrade(req, socket, head, onConnection);
  }

  const server = createServer(onRequest);

  server.on('upgrade', onUpgrade);
  server.on('clientError', (_error, socket) => socket.destroy());

  /** 이전 주기의 ping 에 답이 없는 연결을 끊고, 남은 연결에 다시 ping 한다 */
  function sweep(): void {
    for (const conn of conns) {
      if (!conn.alive) {
        log.info('ping_timeout', { conn: conn.id, user: conn.userId ?? undefined });
        detach(conn);
        conn.ws.terminate();
        continue;
      }

      conn.alive = false;
      conn.ws.ping();
    }
  }

  return {
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, () => {
          server.off('error', reject);
          pingTimer = setInterval(sweep, pingIntervalMs);
          resolve(server.address() as AddressInfo);
        });
      });
    },

    async shutdown() {
      if (shuttingDown) return;

      shuttingDown = true;

      if (pingTimer) clearInterval(pingTimer);

      const closed = new Promise<void>((resolve) => server.close(() => resolve()));

      server.closeIdleConnections();

      for (const conn of conns) close(conn, RELAY_CLOSE_CODE.GOING_AWAY, 'server_shutdown');

      // close 핸드셰이크를 잠시 기다리고, 남은 소켓은 강제로 끊는다
      const deadline = Date.now() + shutdownGraceMs;

      while (conns.size > 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20));
      for (const conn of conns) conn.ws.terminate();
      server.closeAllConnections();
      await closed;
    },

    stats,
  };
}
