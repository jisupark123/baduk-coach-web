/** 방장 heartbeat 가 이 시간 이상 끊기면 서버가 승계를 허용한다 */
export const OWNER_GRACE_MS = 90_000;
/** 방장이 heartbeat 를 보내는 간격 */
export const OWNER_HEARTBEAT_MS = 30_000;
/** 승계 요청이 거절된 뒤 다시 시도하는 간격 */
export const CLAIM_RETRY_MS = 15_000;

/**
 * 방장 승계 후보. 방장을 제외하고 editor 이면서 지금 접속 중인 첫 사람.
 * `members` 는 입장 순(joined_at 오름차순)이어야 한다.
 */
export function pickSuccessor({
  members,
  onlineIds,
  ownerId,
}: {
  members: { userId: string; role: string }[];
  onlineIds: ReadonlySet<string>;
  ownerId: string;
}): string | null {
  const successor = members.find(
    (member) => member.userId !== ownerId && member.role === 'editor' && onlineIds.has(member.userId),
  );

  return successor?.userId ?? null;
}
