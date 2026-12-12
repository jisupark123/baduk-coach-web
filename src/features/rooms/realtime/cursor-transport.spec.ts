import { describe, expect, it } from 'vitest';

import { createSupabaseCursorTransport, type CursorChannel } from '@/features/rooms/realtime/cursor-transport';

/** 보낸 메시지를 쌓아 두고 이벤트를 직접 쏠 수 있는 가짜 채널 */
function fakeChannel(state: string) {
  const sent: unknown[] = [];
  const bindings: { event: string; callback: (message: { payload: unknown }) => void }[] = [];

  const channel = {
    state,
    on(_type: string, filter: { event: string }, callback: (message: { payload: unknown }) => void) {
      bindings.push({ event: filter.event, callback });

      return channel;
    },
    send(message: unknown) {
      sent.push(message);

      return Promise.resolve('ok');
    },
  };

  const emit = (event: string, payload: unknown) =>
    bindings.filter((bind) => bind.event === event).forEach((bind) => bind.callback({ payload }));

  return { channel: channel as unknown as CursorChannel, raw: channel, sent, emit };
}

describe('createSupabaseCursorTransport', () => {
  it('채널이 joined 일 때만 준비된 상태다.', () => {
    const { channel, raw } = fakeChannel('joining');
    const transport = createSupabaseCursorTransport(channel);

    expect(transport.isReady()).toBe(false);

    raw.state = 'joined';

    expect(transport.isReady()).toBe(true);
  });

  it('broadcast 메시지로 보낸다.', () => {
    const { channel, sent } = fakeChannel('joined');

    createSupabaseCursorTransport(channel).send('cursor', { u: 'a' });

    expect(sent).toEqual([{ type: 'broadcast', event: 'cursor', payload: { u: 'a' } }]);
  });

  it('구독한 이벤트의 payload 만 넘기고, 해제한 뒤에는 부르지 않는다.', () => {
    const { channel, emit } = fakeChannel('joined');
    const received: unknown[] = [];
    const unsubscribe = createSupabaseCursorTransport(channel).subscribe('cursor', (payload) => received.push(payload));

    emit('cursor', 1);
    emit('cursor_leave', 2);
    unsubscribe();
    emit('cursor', 3);

    expect(received).toEqual([1]);
  });
});
