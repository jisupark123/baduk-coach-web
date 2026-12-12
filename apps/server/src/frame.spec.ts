import { describe, expect, it } from 'vitest';

import { parseClientFrame, peersFrame, PONG_FRAME, readyFrame } from '@/frame';

const ROOM = '0b5f1a3e-6c2d-4e8f-9a1b-2c3d4e5f6a7b';

describe('parseClientFrame', () => {
  it('join: room·token 을 꺼내고 room 은 소문자로 맞춘다', () => {
    expect(parseClientFrame(JSON.stringify({ t: 'join', room: ROOM.toUpperCase(), token: 'abc' }))).toEqual({
      kind: 'join',
      room: ROOM,
      token: 'abc',
    });
  });

  it('join: room 이 UUID 가 아니면 거부한다(URL 인젝션 방지)', () => {
    for (const room of ['', 'x', `${ROOM}&user_id=eq.x`, `${ROOM} `, 123, null]) {
      expect(parseClientFrame(JSON.stringify({ t: 'join', room, token: 'abc' }))).toEqual({
        kind: 'invalid',
        reason: 'room',
      });
    }
  });

  it('join: token 이 비었거나 문자열이 아니면 거부한다', () => {
    expect(parseClientFrame(JSON.stringify({ t: 'join', room: ROOM, token: '' })).kind).toBe('invalid');
    expect(parseClientFrame(JSON.stringify({ t: 'join', room: ROOM })).kind).toBe('invalid');
    expect(parseClientFrame(JSON.stringify({ t: 'join', room: ROOM, token: 1 })).kind).toBe('invalid');
  });

  it('msg: 이벤트 이름이 형식에 맞으면 통과한다. p 는 해석하지 않는다', () => {
    expect(parseClientFrame('{"t":"msg","e":"cursor","p":{"x":1}}')).toEqual({ kind: 'msg' });
    expect(parseClientFrame('{"t":"msg","e":"cursor_move","p":null}')).toEqual({ kind: 'msg' });
    expect(parseClientFrame('{"t":"msg","e":"cursor"}')).toEqual({ kind: 'msg' });
    expect(parseClientFrame(`{"t":"msg","e":"${'a'.repeat(32)}","p":1}`)).toEqual({ kind: 'msg' });
  });

  it('msg: 이벤트 이름이 형식에 맞지 않으면 거부한다', () => {
    for (const e of ['', 'Cursor', 'cursor-move', 'cursor1', 'a'.repeat(33), 1, null]) {
      expect(parseClientFrame(JSON.stringify({ t: 'msg', e, p: 1 }))).toEqual({ kind: 'invalid', reason: 'event' });
    }
  });

  it('ping', () => {
    expect(parseClientFrame('{"t":"ping"}')).toEqual({ kind: 'ping' });
  });

  it('JSON 이 아니거나 객체가 아니거나 타입을 모르면 거부한다', () => {
    expect(parseClientFrame('nope')).toEqual({ kind: 'invalid', reason: 'json' });
    expect(parseClientFrame('[]')).toEqual({ kind: 'invalid', reason: 'not_object' });
    expect(parseClientFrame('null')).toEqual({ kind: 'invalid', reason: 'not_object' });
    expect(parseClientFrame('"msg"')).toEqual({ kind: 'invalid', reason: 'not_object' });
    expect(parseClientFrame('{"t":"ready","peers":[]}')).toEqual({ kind: 'invalid', reason: 'type' });
    expect(parseClientFrame('{}')).toEqual({ kind: 'invalid', reason: 'type' });
  });

  it('중복 키는 JSON.parse 처럼 마지막 값으로 판단한다(받는 쪽 해석과 같다)', () => {
    expect(parseClientFrame('{"t":"msg","e":"cursor","t":"ready"}').kind).toBe('invalid');
  });
});

describe('서버 프레임', () => {
  it('ready·peers·pong', () => {
    expect(JSON.parse(readyFrame(['a', 'b']))).toEqual({ t: 'ready', peers: ['a', 'b'] });
    expect(JSON.parse(peersFrame([]))).toEqual({ t: 'peers', ids: [] });
    expect(JSON.parse(PONG_FRAME)).toEqual({ t: 'pong' });
  });
});
