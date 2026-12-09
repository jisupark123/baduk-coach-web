/**
 * 방장이 나갈 때 방장을 넘겨받을 후보. 방장을 제외하고 editor 이면서 지금 접속 중인 첫 사람.
 * 방장이 "나가기" 없이 사라진 경우는 서버가 넘긴다 (`private.expire_idle_members`).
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
