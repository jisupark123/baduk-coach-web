import { expect, type Page } from '@playwright/test';

/**
 * 커서 통로 판정 — 보낸 커서 메시지가 어느 WebSocket(릴레이 · Supabase Realtime)으로 나갔는지 세고, 상대 화면의 커서 위치를 읽는다.
 * 앱의 통로 선택(src/features/rooms/realtime/cursor-failover.ts)을 바깥(브라우저의 실제 소켓)에서 확인한다.
 */

/** 커서 메시지 이벤트 이름(src/features/rooms/realtime/cursor.ts 의 CURSOR_EVENT) */
const CURSOR_EVENT = 'cursor';

export type CursorRoute = 'relay' | 'supabase';

export interface SentCursor {
  route: CursorRoute;
  /** 테스트 프로세스가 프레임을 본 시각(ms, Date.now) */
  at: number;
}

/** 소켓 주소로 통로를 가른다. 릴레이는 경로가 `/cursor`로 끝나고(packages/contracts 의 RELAY_PATH), Supabase 는 Realtime 경로다 */
function routeOf(url: string): CursorRoute | null {
  const { pathname } = new URL(url);

  if (pathname.endsWith('/cursor')) return 'relay';
  if (pathname.endsWith('/realtime/v1/websocket')) return 'supabase';

  return null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Supabase Realtime 의 바이너리 broadcast 송신 프레임 종류(@supabase/realtime-js serializer 의 `KINDS.userBroadcastPush`) */
const USER_BROADCAST_PUSH = 3;

/**
 * Supabase Realtime 이 보낸 broadcast 의 이벤트 이름. broadcast 가 아니면 null.
 * - 바이너리(realtime-js 가 broadcast 를 보내는 형식): `[종류][join_ref 길이][ref 길이][topic 길이][event 길이][metadata 길이][인코딩]`
 *   7바이트 헤더 뒤에 join_ref · ref · topic · event · metadata · payload 가 차례로 붙는다.
 * - 텍스트(Phoenix JSON): `[join_ref, ref, topic, "broadcast", {"event": ...}]`.
 */
function supabaseBroadcastEvent(payload: string | Buffer): string | null {
  if (typeof payload !== 'string') {
    if (payload.length < 7 || payload[0] !== USER_BROADCAST_PUSH) return null;

    const [joinRefLength, refLength, topicLength, eventLength] = payload.subarray(1, 5);
    const start = 7 + joinRefLength! + refLength! + topicLength!;

    return payload.subarray(start, start + eventLength!).toString('utf8');
  }

  const frame = parseJson(payload);

  if (!Array.isArray(frame) || frame[3] !== 'broadcast') return null;

  const event = (frame[4] as { event?: unknown } | null)?.event;

  return typeof event === 'string' ? event : null;
}

/** 프레임 하나가 커서 메시지인가. 릴레이는 `{"t":"msg","e":"cursor","p":...}`(packages/contracts 의 RelayMsgFrame) */
function isCursorFrame(route: CursorRoute, payload: string | Buffer): boolean {
  if (route === 'supabase') return supabaseBroadcastEvent(payload) === CURSOR_EVENT;
  if (typeof payload !== 'string') return false;

  const frame = parseJson(payload) as { t?: unknown; e?: unknown } | null;

  return frame?.t === 'msg' && frame.e === CURSOR_EVENT;
}

/**
 * 페이지가 **이후에 여는** WebSocket 에서 보낸 커서 메시지를 모은다. 이미 열린 소켓은 보이지 않으므로 부른 뒤 페이지를 다시 연다.
 */
export function watchSentCursors(page: Page): SentCursor[] {
  const sent: SentCursor[] = [];

  page.on('websocket', (socket) => {
    const route = routeOf(socket.url());

    if (!route) return;

    socket.on('framesent', ({ payload }) => {
      if (isCursorFrame(route, payload)) sent.push({ route, at: Date.now() });
    });
  });

  return sent;
}

/** 반상 안의 한 점(왼쪽 위 0,0 · 오른쪽 아래 1,1)으로 마우스를 옮긴다. 판 영역은 테두리 두께(2px)만큼 안쪽이다(BoardStage.tsx) */
export async function moveOnBoard(page: Page, x: number, y: number, steps = 4) {
  const box = await page.getByTestId('board-stage').boundingBox();

  if (!box) throw new Error('반상이 화면에 없습니다');

  await page.mouse.move(box.x + 2 + x * (box.width - 4), box.y + 2 + y * (box.height - 4), { steps });
}

/** 상대 커서가 판 영역의 어디에 그려졌는가(0~1). 커서가 없으면 null */
async function remoteCursorAt(page: Page): Promise<{ x: number; y: number } | null> {
  const cursor = page.getByTestId('remote-cursor');

  if ((await cursor.count()) === 0) return null;

  return cursor.first().evaluate((el) => {
    const match = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px/.exec((el as HTMLElement).style.transform);
    const box = el.parentElement?.getBoundingClientRect();

    return match && box ? { x: Number(match[1]) / box.width, y: Number(match[2]) / box.height } : null;
  });
}

/** 상대 화면의 커서가 그 점(판 영역 비율)에 그려질 때까지 기다린다. 두 화면의 판 크기가 달라도 비율은 같다 */
export async function expectRemoteCursorAt(page: Page, x: number, y: number) {
  await expect
    .poll(
      async () => {
        const at = await remoteCursorAt(page);

        return at ? Math.max(Math.abs(at.x - x), Math.abs(at.y - y)) : Infinity;
      },
      { message: `상대 화면의 커서가 (${x}, ${y})에 오지 않았습니다` },
    )
    .toBeLessThan(0.02);
}

/**
 * 반상 위에서 마우스를 계속 움직이면서, 커서 메시지가 `route`로 나갈 때까지 기다린다. 그 첫 메시지를 돌려준다.
 * 움직임은 poll 의 매 회차에 한 번씩 준다 — 통로가 바뀌는 시점을 놓치지 않게 짧은 간격으로 계속 보낸다.
 */
export async function moveUntilRoute(
  page: Page,
  sent: SentCursor[],
  route: CursorRoute,
  { since = Date.now(), timeout }: { since?: number; timeout: number },
): Promise<SentCursor> {
  let step = 0;

  await expect
    .poll(
      async () => {
        const found = sent.some((frame) => frame.at >= since && frame.route === route);

        step += 1;
        await moveOnBoard(page, 0.35 + 0.1 * (step % 4), 0.4 + 0.05 * (step % 3), 2);

        return found;
      },
      { timeout, intervals: [200], message: `${timeout}ms 안에 커서 메시지가 ${route} 소켓으로 나가지 않았습니다` },
    )
    .toBe(true);

  return sent.find((frame) => frame.at >= since && frame.route === route)!;
}

/**
 * 한 점으로 옮겨 상대 화면에 그 커서가 그려지는 것을 확인하고, 그동안 보낸 커서 메시지가 모두 `route`로 나갔는지 확인한다.
 * 통로마다 메시지 하나를 한쪽으로만 보내므로(cursor-failover.ts) 상대가 받은 것도 그 통로를 거친 것이다.
 */
export async function expectCursorVia(
  sender: Page,
  receiver: Page,
  sent: SentCursor[],
  route: CursorRoute,
  [x, y]: [number, number],
) {
  const mark = sent.length;

  await moveOnBoard(sender, x, y);
  await expectRemoteCursorAt(receiver, x, y);

  const routes = sent.slice(mark).map((frame) => frame.route);

  expect(routes.length, '커서 메시지를 하나도 보내지 않았습니다').toBeGreaterThan(0);
  expect(new Set(routes), `커서 메시지가 ${route} 소켓으로만 나가야 합니다`).toEqual(new Set([route]));
}
