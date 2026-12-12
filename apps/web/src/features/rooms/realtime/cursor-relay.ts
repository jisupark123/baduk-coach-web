import {
  RELAY_CLOSE_CODE,
  RELAY_EVENT_PATTERN,
  RELAY_MAX_FRAME_BYTES,
  RELAY_MAX_MSG_FRAME_BYTES,
  type RelayClientFrame,
  type RelayServerFrame,
} from '@baduk-coach/contracts';

import { parseRelayServerFrame } from '@/features/rooms/realtime/cursor-relay-protocol';
import type { CursorTransport } from '@/features/rooms/realtime/cursor-transport';

/** 릴레이 통로. 커서 통로 약속에 릴레이 고유 기능(접속 구성 · 정리)을 더한다 */
export type RelayCursorTransport = CursorTransport & {
  /** 릴레이가 알려 준 지금 같은 방에 릴레이로 붙어 있는 다른 사용자 id. ready 가 아니면 빈 집합 */
  peers(): ReadonlySet<string>;
  /** 연결을 시작한다. 이미 시작했으면 아무것도 하지 않는다. `close` 뒤에 다시 부르면 처음부터 연결한다 */
  start(): void;
  /**
   * 타이머 · `online` 리스너 · 소켓을 모두 치운다. 방을 나가거나 방이 바뀌면 부른다.
   * 구독은 남긴다 — 해제는 구독한 쪽이 한다(StrictMode 가 effect 를 다시 돌려도 구독이 그대로 이어진다)
   */
  close(): void;
};

/** 릴레이가 쓰는 소켓의 최소 모양. 테스트에서 가짜 소켓을 넣을 수 있게 좁혀 둔다 */
export type RelaySocket = Pick<
  WebSocket,
  'readyState' | 'send' | 'close' | 'onopen' | 'onmessage' | 'onclose' | 'onerror'
>;

export type RelayOptions = {
  /** 경로까지 포함한 전체 주소 (`wss://relay.example.com/cursor`) */
  url: string;
  roomId: string;
  /** 연결할 때마다 부른다. Supabase access token, 세션이 없으면 null */
  getToken: () => Promise<string | null>;
  createSocket?: (url: string) => RelaySocket;
  /** `online` 이벤트를 받을 곳. 생략하면 `start` 때의 `window`(서버 렌더에서는 없음), null 이면 듣지 않는다 */
  onlineTarget?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null;
  /** 지터용 난수(0~1). 테스트에서 고정한다 */
  random?: () => number;
};

/** 첫 재연결 대기(ms). 실패할 때마다 두 배 */
export const RELAY_RETRY_BASE_MS = 1000;
/** 재연결 대기 상한(ms) */
export const RELAY_RETRY_MAX_MS = 30_000;
/** 방 멤버가 아니라고 거절(4403)당했을 때의 최소 대기(ms). 승인 전에 계속 두드리지 않는다 */
export const RELAY_FORBIDDEN_RETRY_MS = 60_000;
/**
 * ready 상태에서 ping 을 보내는 간격(ms). pong 을 받고 나서 이만큼 뒤에 다음 ping 을 보낸다.
 *
 * 서버 VM 이 조용히 죽으면(전원 · 네트워크 단절) 브라우저는 TCP 단절을 수 분 동안 모른다 — `close` 이벤트를
 * 기다리면 그동안 보낸 커서가 전부 사라진다. 응용 계층 ping 이 서버 장애를 알아채는 유일한 수단이다.
 */
export const RELAY_PING_INTERVAL_MS = 5000;
/** ping 뒤 이 시간 안에 pong 이 없으면 죽은 연결로 본다(ms). 감지까지 최대 `PING_INTERVAL + PONG_TIMEOUT`(약 10초) */
export const RELAY_PONG_TIMEOUT_MS = 5000;
/**
 * 소켓을 만든 뒤 ready 까지 기다리는 상한(ms). 서버가 연결은 받았는데 응답하지 않는 경우를 끊는다.
 * 서버의 join 시간 초과(5초)보다 길게 둬 서버가 먼저 닫을 기회를 준다
 */
export const RELAY_HANDSHAKE_TIMEOUT_MS = 10_000;

/** 클라이언트가 소켓을 닫을 때 쓰는 종료 코드. 브라우저가 허용하는 코드는 1000 과 3000~4999 뿐이다 */
const CLIENT_CLOSE_CODE = 1000;

const OPEN = 1;

const EMPTY_PEERS: ReadonlySet<string> = new Set<string>();

const encoder = new TextEncoder();

/** `failures` 번 실패한 뒤의 재연결 대기(ms). 상한까지 두 배씩 늘리고, 동시에 몰리지 않게 절반 범위에서 흔든다 */
export function relayRetryDelay(failures: number, random: () => number = Math.random): number {
  const base = Math.min(RELAY_RETRY_MAX_MS, RELAY_RETRY_BASE_MS * 2 ** failures);

  return Math.round(base / 2 + (base / 2) * random());
}

/**
 * 환경변수의 릴레이 주소를 검증한다. 비었거나 ws/wss 주소가 아니면 null — 릴레이를 쓰지 않는다.
 * 잘못된 주소로 `new WebSocket` 을 부르면 예외가 나고 재연결만 반복하므로 여기서 거른다.
 */
export function resolveCursorRelayUrl(raw: string | undefined): string | null {
  const value = raw?.trim();

  if (!value) return null;

  try {
    const { protocol } = new URL(value);

    return protocol === 'ws:' || protocol === 'wss:' ? value : null;
  } catch {
    return null;
  }
}

const defaultCreateSocket = (url: string): RelaySocket => new WebSocket(url);

/**
 * 커서 릴레이 서버로 커서를 실어 나른다. 만들기만 해서는 연결하지 않는다 — `start` 로 시작하고 `close` 로 치운다.
 * 렌더 중에 만들고(부수 효과 없음) effect 에서 시작 · 정리할 수 있게 둘을 나눈다.
 *
 * 수명: 소켓 생성 → `join` → 서버의 `ready` → (ping/pong 으로 생존 확인) → 끊기면 백오프 뒤 처음부터.
 * `isReady()` 는 `ready` 를 받은 뒤부터 그 소켓이 끊길 때까지만 true 다.
 *
 * 끊긴 소켓은 `close` 이벤트를 기다리지 않고 핸들러를 떼어 버린다 — 죽은 연결의 `close()` 는 닫는 핸드셰이크를
 * 끝내지 못해 이벤트가 한참 뒤에야 온다. 늦게 온 이벤트가 새 소켓의 상태를 건드리지 않게 소켓마다 핸들러가
 * 자기 소켓이 현재 소켓인지 확인한다.
 */
export function createRelayCursorTransport({
  url,
  roomId,
  getToken,
  createSocket = defaultCreateSocket,
  onlineTarget,
  random = Math.random,
}: RelayOptions): RelayCursorTransport {
  const handlers = new Map<string, Set<(payload: unknown) => void>>();

  // start 때 정한다. 렌더 중(서버 포함)에 만들어도 `window` 를 건드리지 않게 미룬다
  let listenTarget: RelayOptions['onlineTarget'] = null;
  // start 뒤 close 전까지 true
  let running = false;
  // close 마다 는다. 토큰을 읽는 사이에 close(· 재시작)되면 그 연결 시도를 버린다
  let generation = 0;
  let socket: RelaySocket | null = null;
  // 토큰을 읽는 중. 이때 들어온 재시도 요청은 무시한다
  let connecting = false;
  let ready = false;
  let peers = EMPTY_PEERS;
  // ready 이후로 연속 실패한 횟수. 재연결 대기를 정한다
  let failures = 0;
  // 직전 종료 코드. 4401 이 거듭되는지 본다
  let lastCloseCode: number | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryForbidden = false;
  let handshakeTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setTimeout> | null = null;
  let pongTimer: ReturnType<typeof setTimeout> | null = null;
  // 재연결 예약 · 연결이 서로를 부른다. 아래에서 채운다
  let connect: () => Promise<void> = () => Promise.resolve();

  const clear = (timer: ReturnType<typeof setTimeout> | null) => {
    if (timer !== null) clearTimeout(timer);

    return null;
  };

  const sendFrame = (frame: RelayClientFrame) => {
    if (!socket || socket.readyState !== OPEN) return;

    const data = JSON.stringify(frame);

    // 넘치는 프레임은 서버가 연결째 닫는다(1009). 하나 버리는 편이 낫다. join 은 토큰이 실려 msg 보다 상한이 크다
    const limit = frame.t === 'msg' ? RELAY_MAX_MSG_FRAME_BYTES : RELAY_MAX_FRAME_BYTES;

    if (encoder.encode(data).length > limit) return;

    socket.send(data);
  };

  /** 지금 소켓을 버린다. 핸들러를 떼므로 이 소켓의 이벤트는 더 오지 않는다 */
  const discardSocket = () => {
    handshakeTimer = clear(handshakeTimer);
    pingTimer = clear(pingTimer);
    pongTimer = clear(pongTimer);
    ready = false;
    peers = EMPTY_PEERS;

    const current = socket;

    socket = null;

    if (!current) return;

    current.onopen = null;
    current.onmessage = null;
    current.onclose = null;
    current.onerror = null;

    try {
      current.close(CLIENT_CLOSE_CODE);
    } catch {
      // 이미 닫혔으면 할 일이 없다
    }
  };

  const scheduleReconnect = (code: number | null) => {
    if (!running) return;

    // 토큰 만료는 세션을 새로 읽으면 바로 풀린다. 연달아 4401 이면 다른 원인이니 백오프한다
    const firstUnauthorized = code === RELAY_CLOSE_CODE.UNAUTHORIZED && lastCloseCode !== RELAY_CLOSE_CODE.UNAUTHORIZED;
    let delay = firstUnauthorized ? 0 : relayRetryDelay(failures, random);

    retryForbidden = code === RELAY_CLOSE_CODE.FORBIDDEN;

    if (retryForbidden) delay = Math.max(RELAY_FORBIDDEN_RETRY_MS, delay);

    failures += 1;
    lastCloseCode = code;
    retryTimer = clear(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void connect();
    }, delay);
  };

  /** 연결을 버리고 재연결을 예약한다. `code` 는 서버가 닫은 코드, 클라이언트가 포기했으면 null */
  const fail = (code: number | null) => {
    discardSocket();
    scheduleReconnect(code);
  };

  const schedulePing = () => {
    pingTimer = clear(pingTimer);
    pingTimer = setTimeout(() => {
      pingTimer = null;
      sendFrame({ t: 'ping' });
      pongTimer = setTimeout(() => {
        pongTimer = null;
        fail(null);
      }, RELAY_PONG_TIMEOUT_MS);
    }, RELAY_PING_INTERVAL_MS);
  };

  const handleFrame = (frame: RelayServerFrame) => {
    switch (frame.t) {
      case 'ready':
        ready = true;
        peers = new Set(frame.peers);
        failures = 0;
        lastCloseCode = null;
        handshakeTimer = clear(handshakeTimer);
        schedulePing();

        return;
      case 'peers':
        if (ready) peers = new Set(frame.ids);

        return;
      case 'msg':
        if (ready) handlers.get(frame.e)?.forEach((handler) => handler(frame.p));

        return;
      case 'pong':
        // 기다리던 pong 일 때만 다음 ping 을 잡는다. 엉뚱한 pong 으로 ping 이 두 줄로 돌지 않게 한다
        if (pongTimer === null) return;

        pongTimer = clear(pongTimer);
        schedulePing();
    }
  };

  connect = async () => {
    if (!running || socket || connecting) return;

    const current = generation;

    retryTimer = clear(retryTimer);
    connecting = true;

    let token: string | null = null;

    try {
      token = await getToken();
    } catch {
      token = null;
    }

    if (current !== generation) return;

    connecting = false;

    // 로그인 세션이 없으면 서버가 어차피 거절한다. 세션이 생길 때를 대비해 백오프로 다시 본다
    if (!token) {
      scheduleReconnect(null);

      return;
    }

    let next: RelaySocket;

    try {
      next = createSocket(url);
    } catch {
      scheduleReconnect(null);

      return;
    }

    socket = next;

    next.onopen = () => sendFrame({ t: 'join', room: roomId, token });
    next.onmessage = (event) => {
      if (socket !== next) return;

      const frame = parseRelayServerFrame(event.data);

      if (frame) handleFrame(frame);
    };
    next.onclose = (event) => {
      if (socket === next) fail(event.code);
    };
    // error 뒤에는 항상 close 가 온다. 처리는 close 에서 한다
    next.onerror = () => undefined;

    handshakeTimer = setTimeout(() => {
      handshakeTimer = null;
      fail(null);
    }, RELAY_HANDSHAKE_TIMEOUT_MS);
  };

  // 네트워크가 돌아오면 백오프를 기다리지 않는다. 멤버가 아니라는 거절(4403)은 네트워크와 무관하므로 그대로 기다린다
  const onOnline = () => {
    if (!running || socket || connecting || retryForbidden) return;

    void connect();
  };

  return {
    isReady: () => ready,
    send: (event, payload) => {
      if (!ready || !RELAY_EVENT_PATTERN.test(event)) return;

      sendFrame({ t: 'msg', e: event, p: payload });
    },
    subscribe: (event, handler) => {
      let set = handlers.get(event);

      if (!set) {
        set = new Set();
        handlers.set(event, set);
      }

      // 같은 함수를 두 번 구독해도 따로 해제되게 감싼다
      const entry = (payload: unknown) => handler(payload);

      set.add(entry);

      return () => {
        handlers.get(event)?.delete(entry);
      };
    },
    peers: () => (ready ? peers : EMPTY_PEERS),
    start: () => {
      if (running) return;

      running = true;
      failures = 0;
      lastCloseCode = null;
      retryForbidden = false;
      listenTarget = onlineTarget === undefined ? (typeof window === 'undefined' ? null : window) : onlineTarget;
      listenTarget?.addEventListener('online', onOnline);
      void connect();
    },
    close: () => {
      if (!running) return;

      running = false;
      generation += 1;
      connecting = false;
      retryTimer = clear(retryTimer);
      listenTarget?.removeEventListener('online', onOnline);
      listenTarget = null;
      discardSocket();
    },
  };
}

/**
 * 설정된 주소가 있을 때만 릴레이 통로를 만든다. 주소가 없거나 잘못됐으면 null 이고 아무 연결도 만들지 않는다 —
 * 그때는 Supabase 통로만 쓰므로 릴레이를 들이기 전과 동작이 같다.
 */
export function createConfiguredRelayTransport(
  rawUrl: string | undefined,
  options: Omit<RelayOptions, 'url'>,
): RelayCursorTransport | null {
  const url = resolveCursorRelayUrl(rawUrl);

  return url ? createRelayCursorTransport({ ...options, url }) : null;
}
