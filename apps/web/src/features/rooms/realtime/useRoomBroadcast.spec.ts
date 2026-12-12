import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { bindBroadcast, useChannelBroadcast, type BroadcastChannel } from '@/features/rooms/realtime/useRoomBroadcast';

/** 바인딩을 쌓아 두고 이벤트를 직접 쏠 수 있는 가짜 채널. realtime-js 처럼 해제 API 가 없다 */
function fakeChannel() {
  const bindings: { event: string; callback: (message: { payload: unknown }) => void }[] = [];

  const channel = {
    on(_type: string, filter: { event: string }, callback: (message: { payload: unknown }) => void) {
      bindings.push({ event: filter.event, callback });

      return channel;
    },
  };

  const emit = (event: string, payload: unknown) =>
    bindings.filter((bind) => bind.event === event).forEach((bind) => bind.callback({ payload }));

  return { channel: channel as unknown as BroadcastChannel, bindings, emit };
}

function Probe({ channel, handler }: { channel: BroadcastChannel | null; handler: (payload: number) => void }) {
  useChannelBroadcast<number>(channel, 'op', handler);

  return null;
}

describe('bindBroadcast', () => {
  it('채널이 없으면 아무것도 걸지 않는다', () => {
    expect(bindBroadcast(null, 'op', () => undefined)).toBeUndefined();
  });

  it('건 이벤트의 payload 만 넘기고, 무력화한 뒤에는 부르지 않는다', () => {
    const { channel, emit } = fakeChannel();
    const received: unknown[] = [];
    const dispose = bindBroadcast(channel, 'op', (payload) => received.push(payload));

    emit('op', 1);
    emit('room', 2);
    dispose?.();
    emit('op', 3);

    expect(received).toEqual([1]);
  });
});

describe('useChannelBroadcast', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
  });

  // 같은 컴포넌트를 props 만 바꿔 다시 그린다 — 렌더마다 컴포넌트를 새로 만들면 리마운트가 돼 검증이 무의미해진다
  const render = (channel: BroadcastChannel | null, handler: (payload: number) => void) => {
    act(() => root.render(createElement(Probe, { channel, handler })));
  };

  it('핸들러가 바뀌어도 채널당 한 번만 걸고, 마지막으로 커밋된 핸들러를 부른다', () => {
    const { channel, bindings, emit } = fakeChannel();
    const calls: string[] = [];

    render(channel, (payload) => calls.push(`first:${payload}`));
    render(channel, (payload) => calls.push(`second:${payload}`));
    render(channel, (payload) => calls.push(`third:${payload}`));

    emit('op', 1);

    expect(bindings).toHaveLength(1);
    expect(calls).toEqual(['third:1']);
  });

  it('채널이 null 이면 아무것도 하지 않는다', () => {
    const calls: number[] = [];

    expect(() => render(null, (payload) => calls.push(payload))).not.toThrow();
    expect(calls).toEqual([]);
  });

  it('채널이 바뀌면 새 채널에 걸고, 이전 채널의 핸들러는 무력화한다', () => {
    const before = fakeChannel();
    const after = fakeChannel();
    const calls: string[] = [];
    const handler = (payload: number) => calls.push(`got:${payload}`);

    render(before.channel, handler);
    render(after.channel, handler);

    before.emit('op', 1);
    after.emit('op', 2);

    expect(after.bindings).toHaveLength(1);
    expect(calls).toEqual(['got:2']);
  });

  it('언마운트 뒤에는 부르지 않는다', () => {
    const { channel, emit } = fakeChannel();
    const calls: number[] = [];

    render(channel, (payload) => calls.push(payload));
    act(() => root.render(null));
    emit('op', 1);

    expect(calls).toEqual([]);
  });
});
