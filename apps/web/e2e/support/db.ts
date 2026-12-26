import { execFileSync } from 'node:child_process';

import { requireContext } from '../../../../scripts/dev/worktree-info.mjs';

/** 방 ID(uuid) 패턴. 앵커 없이 두고 쓰는 쪽에서 위치를 정한다 */
export const ROOM_ID_PATTERN = '[0-9a-f-]{36}';

/**
 * 이 체크아웃의 로컬 Supabase DB 에 postgres 로 SQL 을 실행한다 — 화면으로 만들 수 없는 상태(시간 경과 · cron 실행)를 흉내 낼 때만 쓴다.
 * 컨테이너 이름은 Supabase CLI 규칙(`supabase_db_<프로젝트 ID>`)이고, 프로젝트 ID 는 worktree 마다 다르다(레포 루트의 docs/LOCAL_DEV.md).
 * 호스트에 psql 이 없어도 되도록 컨테이너 안의 psql 을 쓴다.
 */
const { projectId } = requireContext();

const DB_CONTAINER = `supabase_db_${projectId}`;

/** 결과의 첫 행 첫 열을 문자열로 돌려준다(없으면 빈 문자열). 여러 문장이면 마지막 문장의 결과다 */
export function sql(query: string): string {
  return execFileSync(
    'docker',
    [
      'exec',
      '-i',
      DB_CONTAINER,
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-qtA',
      '-c',
      query,
    ],
    { encoding: 'utf8' },
  ).trim();
}

/** uuid 만 받는다 — 방 ID 를 SQL 에 그대로 넣으므로 다른 문자열이 섞이지 않게 막는다 */
function roomLiteral(roomId: string) {
  if (!new RegExp(`^${ROOM_ID_PATTERN}$`).test(roomId)) throw new Error(`방 ID 가 uuid 가 아닙니다: ${roomId}`);

  return `'${roomId}'::uuid`;
}

export function roomExists(roomId: string): boolean {
  return sql(`select exists (select 1 from public.rooms where id = ${roomLiteral(roomId)})`) === 't';
}

/** 방의 마지막 활동이 몇 초 전인가 */
export function roomIdleSeconds(roomId: string): number {
  return Number(
    sql(
      `select extract(epoch from now() - last_active_at)::int from private.room_activity where room_id = ${roomLiteral(roomId)}`,
    ),
  );
}

/** 방의 마지막 활동을 `minutes`분 전으로 돌리는 SQL 문 */
function ageRoomStatement(roomId: string, minutes: number) {
  return (
    `update private.room_activity set last_active_at = now() - interval '${Math.trunc(minutes)} minutes' ` +
    `where room_id = ${roomLiteral(roomId)}`
  );
}

/** 방의 마지막 활동을 `minutes`분 전으로 돌린다 */
export function ageRoom(roomId: string, minutes: number) {
  sql(ageRoomStatement(roomId, minutes));
}

/**
 * pg_cron 이 10분마다 하는 정리를 지금 한 번 돌린다. 지운 방 수를 돌려준다.
 * `ageMinutes`를 주면 같은 트랜잭션에서 그 방의 활동을 먼저 과거로 돌린다 — 화면이 열려 있는 방이어도
 * 두 문장 사이에 신호가 끼어들어 활동 시각을 되돌리지 못한다.
 */
export function runCleanup(options: { roomId: string; ageMinutes: number } | null = null): number {
  const age = options ? `${ageRoomStatement(options.roomId, options.ageMinutes)}; ` : '';

  // psql -c 의 여러 문장은 한 트랜잭션으로 실행된다
  return Number(sql(`${age}select private.cleanup_idle_rooms()`).split('\n').at(-1));
}

export function memberCount(roomId: string): number {
  return Number(sql(`select count(*) from public.room_members where room_id = ${roomLiteral(roomId)}`));
}

/**
 * pg_cron 이 1분마다 하는 멤버 정리를 지금 한 번 돌린다. 이번 호출로 그 방에서 내보낸 멤버 수를 돌려준다.
 * 같은 트랜잭션에서 그 방의 방장(`owner`) 또는 방장이 아닌 멤버(`others`)의 마지막 활동을 `ageMinutes`분 전으로
 * 먼저 돌린다 — 화면이 열려 있는 멤버여도 두 문장 사이에 신호가 끼어들어 활동 시각을 되돌리지 못한다.
 *
 * 정리 함수는 모든 방을 훑으므로 반환값(전체 수)에는 앞선 실행이 남긴 다른 방 멤버가 섞인다.
 * 그래서 그 방의 만료 기록 중 이번 트랜잭션에서 남긴 행(`expired_at = now()`, 트랜잭션 안에서 같은 값)만 센다.
 */
export function runMemberExpiry({
  roomId,
  who,
  ageMinutes,
}: {
  roomId: string;
  who: 'owner' | 'others';
  ageMinutes: number;
}): number {
  const room = roomLiteral(roomId);
  const age =
    `update private.room_member_activity a set last_seen_at = now() - interval '${Math.trunc(ageMinutes)} minutes' ` +
    `from public.rooms r where r.id = ${room} and a.room_id = r.id and a.user_id ${who === 'owner' ? '=' : '<>'} r.owner_id`;

  const expired = `select count(*) from private.room_member_expirations where room_id = ${room} and expired_at = now()`;

  // psql -c 의 여러 문장은 한 트랜잭션으로 실행된다
  return Number(sql(`${age}; select private.expire_idle_members(); ${expired}`).split('\n').at(-1));
}
