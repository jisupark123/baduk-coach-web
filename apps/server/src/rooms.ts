/**
 * 방 상태(순수 로직) — 방마다 붙어 있는 연결과 사용자, peers 계산, 연결 수 제한.
 *
 * 연결 객체(M)는 무엇이든 된다(relay.ts 는 연결 상태 객체를 넣는다). 여기서는 ready 를 통과한 연결만 다룬다.
 *
 * peers 정의: 같은 방에 지금 붙어 있는 **다른 사용자**의 user id(중복 제거, 받는 사람 자신 제외).
 * 따라서 한 연결의 peers 는 방의 "사용자 집합"이 바뀔 때만 달라진다 — 이미 있는 사용자가 연결을 하나 더 붙이거나
 * 여러 연결 중 하나만 떼면 아무에게도 알리지 않는다.
 */

export interface RoomLimits {
  /** 방 하나의 최대 연결 수 */
  maxConnectionsPerRoom: number;
  /** 방 안에서 같은 사용자의 최대 연결 수 */
  maxConnectionsPerUser: number;
}

/** peers 목록이 달라진 연결과 그 연결이 받을 새 목록 */
export interface PeersUpdate<M> {
  member: M;
  ids: string[];
}

export type JoinResult<M> =
  | { ok: true; peers: string[]; updates: PeersUpdate<M>[] }
  | { ok: false; reason: 'room_full' | 'user_limit' };

interface Room<M> {
  /** user id → 그 사용자의 연결들. Map 의 순서(먼저 들어온 사용자 순)가 peers 순서가 된다 */
  users: Map<string, Set<M>>;
  /** 방의 모든 연결(전달할 때 순회한다) */
  all: Set<M>;
}

const EMPTY: ReadonlySet<never> = new Set();

function peersOf<M>(room: Room<M>, userId: string): string[] {
  const ids: string[] = [];

  for (const id of room.users.keys()) if (id !== userId) ids.push(id);

  return ids;
}

/** changedUserId 를 뺀 모든 사용자의 연결에 각자의 새 peers 목록을 만든다 */
function othersUpdates<M>(room: Room<M>, changedUserId: string): PeersUpdate<M>[] {
  const updates: PeersUpdate<M>[] = [];

  for (const [userId, connections] of room.users) {
    if (userId === changedUserId) continue;

    const ids = peersOf(room, userId);

    for (const member of connections) updates.push({ member, ids });
  }

  return updates;
}

export class RoomRegistry<M> {
  private readonly rooms = new Map<string, Room<M>>();
  private readonly limits: RoomLimits;

  constructor(limits: RoomLimits) {
    this.limits = limits;
  }

  /** 연결이 하나 이상 있는 방의 수 */
  get roomCount(): number {
    return this.rooms.size;
  }

  /** 지금 들어올 수 있는지만 본다(상태를 바꾸지 않는다). 인증 전에 빈자리가 없는 방을 일찍 거르는 데 쓴다. */
  canJoin(roomId: string, userId?: string): 'ok' | 'room_full' | 'user_limit' {
    const room = this.rooms.get(roomId);

    if (!room) return 'ok';
    if (room.all.size >= this.limits.maxConnectionsPerRoom) return 'room_full';
    if (userId !== undefined && (room.users.get(userId)?.size ?? 0) >= this.limits.maxConnectionsPerUser)
      return 'user_limit';

    return 'ok';
  }

  /**
   * 연결을 방에 넣는다. 제한을 넘으면 넣지 않는다.
   * 성공하면 새 연결의 peers 와, 사용자 집합이 바뀌어 목록이 달라진 다른 연결들의 새 목록을 돌려준다.
   */
  join(roomId: string, userId: string, member: M): JoinResult<M> {
    const verdict = this.canJoin(roomId, userId);

    if (verdict !== 'ok') return { ok: false, reason: verdict };

    let room = this.rooms.get(roomId);

    if (!room) {
      room = { users: new Map(), all: new Set() };
      this.rooms.set(roomId, room);
    }

    let connections = room.users.get(userId);
    const newUser = !connections;

    if (!connections) {
      connections = new Set();
      room.users.set(userId, connections);
    }

    connections.add(member);
    room.all.add(member);

    return { ok: true, peers: peersOf(room, userId), updates: newUser ? othersUpdates(room, userId) : [] };
  }

  /** 연결을 방에서 뺀다. 그 사용자의 마지막 연결이었으면 남은 연결들의 새 peers 목록을 돌려준다. */
  leave(roomId: string, userId: string, member: M): PeersUpdate<M>[] {
    const room = this.rooms.get(roomId);
    const connections = room?.users.get(userId);

    if (!room || !connections?.delete(member)) return [];

    room.all.delete(member);

    if (connections.size > 0) return [];

    room.users.delete(userId);

    if (room.all.size === 0) {
      this.rooms.delete(roomId);

      return [];
    }

    return othersUpdates(room, userId);
  }

  /** 방의 모든 연결. 방이 없으면 빈 집합 */
  members(roomId: string): ReadonlySet<M> {
    return this.rooms.get(roomId)?.all ?? EMPTY;
  }

  /** 사용자에게 보이는 peers(테스트·진단용) */
  peers(roomId: string, userId: string): string[] {
    const room = this.rooms.get(roomId);

    return room ? peersOf(room, userId) : [];
  }
}
