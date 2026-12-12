/**
 * 통합 테스트용 WebSocket 클라이언트 — 받은 프레임을 쌓아 두고 조건에 맞는 프레임·종료를 기다린다.
 */
import { WebSocket } from 'ws';

export const ORIGIN = 'http://localhost:3100';

export interface Closed {
  code: number;
  reason: string;
}

// 테스트에서는 서버 프레임을 느슨하게 다룬다(필드 확인은 expect 가 한다)
export type Frame = Record<string, unknown>;

export class TestClient {
  readonly ws: WebSocket;
  readonly frames: Frame[] = [];
  /** 받은 텍스트 프레임 원문 */
  readonly raw: string[] = [];
  readonly closed: Promise<Closed>;
  private waiters: (() => void)[] = [];

  constructor(ws: WebSocket) {
    this.ws = ws;
    this.closed = new Promise((resolve) =>
      ws.once('close', (code, reason) => resolve({ code, reason: reason.toString() })),
    );
    ws.on('message', (data) => {
      const text = (data as Buffer).toString('utf8');

      this.raw.push(text);
      this.frames.push(JSON.parse(text) as Frame);
      this.notify();
    });
    ws.on('close', () => this.notify());
    // 오류 뒤에는 close 가 온다. 처리하지 않은 error 이벤트로 테스트 프로세스가 죽지 않게 받아 둔다
    ws.on('error', () => {});
  }

  private notify(): void {
    const { waiters } = this;

    this.waiters = [];
    for (const waiter of waiters) waiter();
  }

  send(frame: unknown): void {
    this.ws.send(typeof frame === 'string' ? frame : JSON.stringify(frame));
  }

  join(room: string, token: string): void {
    this.send({ t: 'join', room, token });
  }

  /** 아직 소비하지 않은 프레임 중 조건에 맞는 첫 프레임을 꺼낸다(없으면 올 때까지 기다린다) */
  async next(predicate: (frame: Frame) => boolean = () => true, timeoutMs = 2000): Promise<Frame> {
    const deadline = Date.now() + timeoutMs;

    for (;;) {
      const index = this.frames.findIndex(predicate);

      if (index !== -1) return this.frames.splice(index, 1)[0]!;
      if (this.ws.readyState === WebSocket.CLOSED) throw new Error(`연결이 닫혀 프레임을 받지 못했습니다`);

      const remaining = deadline - Date.now();

      if (remaining <= 0)
        throw new Error(`${timeoutMs}ms 안에 프레임이 오지 않았습니다: ${JSON.stringify(this.frames)}`);

      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remaining);

        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  nextOfType(t: string, timeoutMs?: number): Promise<Frame> {
    return this.next((frame) => frame.t === t, timeoutMs);
  }

  close(): void {
    this.ws.close();
  }
}

/** 연결이 열리면 TestClient 를, 업그레이드가 거절되면 HTTP 상태 코드로 reject 한다 */
export function connect(url: string, origin: string | null = ORIGIN): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, origin === null ? {} : { origin });
    const client = new TestClient(ws);

    ws.once('open', () => resolve(client));
    ws.once('unexpected-response', (_req, res) => {
      reject(Object.assign(new Error(`HTTP ${res.statusCode}`), { status: res.statusCode }));
      ws.terminate();
    });
    ws.once('error', reject);
  });
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
