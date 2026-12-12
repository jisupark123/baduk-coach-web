/** 필드별로 진행 중인 내 낙관적 쓰기 개수 */
export type PendingWrites<T> = ReadonlyMap<keyof T, number>;

/**
 * 서버에서 온 상태(broadcast · 재조회)를 로컬 상태에 합친다.
 *
 * 내 쓰기가 진행 중인 필드는 로컬 값을 지킨다. 연달아 쓰면 앞선 쓰기의 broadcast 가 뒤늦게 도착해
 * 이미 앞당겨 둔 값을 되돌려 놓기 때문이다 (예: 2수까지 둔 화면의 재생 위치가 1수 broadcast 로 1이 된다).
 *
 * `masked` 는 지킨 필드 중 서버 값이 로컬과 달랐던 게 있었는지다. 그 서버 값이 낡은 메아리였는지
 * 남이 나중에 바꾼 값이었는지는 여기서 알 수 없으므로, 쓰기가 모두 끝난 뒤 다시 읽어 맞춰야 한다.
 */
export function mergeServerState<T extends object>(
  local: T,
  server: T,
  pending: PendingWrites<T>,
): { state: T; masked: boolean } {
  const state = { ...server };
  let masked = false;

  for (const [key, count] of pending) {
    if (count <= 0) continue;

    if (!Object.is(local[key], server[key])) masked = true;

    state[key] = local[key];
  }

  return { state, masked };
}
