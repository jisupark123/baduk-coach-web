import { describe, expect, it } from 'vitest';

import { RoomRegistry } from '@/rooms';

interface Member {
  name: string;
}

const LIMITS = { maxConnectionsPerRoom: 4, maxConnectionsPerUser: 2 };

function member(name: string): Member {
  return { name };
}

function summarize(updates: { member: Member; ids: string[] }[]): Record<string, string[]> {
  return Object.fromEntries(updates.map(({ member: m, ids }) => [m.name, ids]));
}

describe('RoomRegistry', () => {
  it('첫 입장은 peers 가 비어 있고 알릴 대상도 없다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);

    expect(rooms.join('r', 'alice', member('a1'))).toEqual({ ok: true, peers: [], updates: [] });
    expect(rooms.roomCount).toBe(1);
  });

  it('새 사용자가 들어오면 기존 사용자의 모든 연결에 자기 자신을 뺀 목록을 알린다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);
    const a1 = member('a1');
    const a2 = member('a2');

    rooms.join('r', 'alice', a1);
    rooms.join('r', 'alice', a2);

    const result = rooms.join('r', 'bob', member('b1'));

    expect(result.ok && result.peers).toEqual(['alice']);
    expect(result.ok && summarize(result.updates)).toEqual({ a1: ['bob'], a2: ['bob'] });
  });

  it('이미 있는 사용자가 연결을 더 붙이면 다른 연결에 알리지 않고, 새 연결은 자기 자신을 뺀 목록을 받는다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);

    rooms.join('r', 'alice', member('a1'));
    rooms.join('r', 'bob', member('b1'));

    const result = rooms.join('r', 'alice', member('a2'));

    expect(result).toEqual({ ok: true, peers: ['bob'], updates: [] });
  });

  it('사용자의 연결 중 하나만 나가면 알리지 않고, 마지막 연결이 나가면 남은 연결에 알린다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);
    const a1 = member('a1');
    const a2 = member('a2');
    const b1 = member('b1');
    const c1 = member('c1');

    rooms.join('r', 'alice', a1);
    rooms.join('r', 'alice', a2);
    rooms.join('r', 'bob', b1);
    rooms.join('r', 'carol', c1);

    expect(rooms.leave('r', 'alice', a1)).toEqual([]);
    expect(summarize(rooms.leave('r', 'alice', a2))).toEqual({ b1: ['carol'], c1: ['bob'] });
    expect(rooms.peers('r', 'bob')).toEqual(['carol']);
  });

  it('마지막 연결이 나가면 방을 지운다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);
    const a1 = member('a1');

    rooms.join('r', 'alice', a1);
    expect(rooms.leave('r', 'alice', a1)).toEqual([]);
    expect(rooms.roomCount).toBe(0);
    expect(rooms.members('r').size).toBe(0);
  });

  it('없는 연결을 빼도 아무 일도 없다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);

    rooms.join('r', 'alice', member('a1'));
    expect(rooms.leave('r', 'alice', member('other'))).toEqual([]);
    expect(rooms.leave('x', 'alice', member('a1'))).toEqual([]);
    expect(rooms.members('r').size).toBe(1);
  });

  it('방은 서로 섞이지 않는다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);

    rooms.join('r1', 'alice', member('a1'));

    const result = rooms.join('r2', 'bob', member('b1'));

    expect(result).toEqual({ ok: true, peers: [], updates: [] });
    expect(rooms.roomCount).toBe(2);
  });

  it('방당 연결 수와 방 안의 같은 사용자 연결 수를 제한한다', () => {
    const rooms = new RoomRegistry<Member>(LIMITS);

    rooms.join('r', 'alice', member('a1'));
    rooms.join('r', 'alice', member('a2'));
    expect(rooms.canJoin('r', 'alice')).toBe('user_limit');
    expect(rooms.join('r', 'alice', member('a3'))).toEqual({ ok: false, reason: 'user_limit' });

    rooms.join('r', 'bob', member('b1'));
    rooms.join('r', 'carol', member('c1'));
    expect(rooms.canJoin('r')).toBe('room_full');
    expect(rooms.join('r', 'dave', member('d1'))).toEqual({ ok: false, reason: 'room_full' });
    // 다른 방은 영향이 없다
    expect(rooms.join('r2', 'alice', member('a9')).ok).toBe(true);
  });
});
