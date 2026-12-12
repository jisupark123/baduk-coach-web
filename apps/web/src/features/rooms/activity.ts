/**
 * 방 활동 신호 — 방 화면을 연 멤버가 주기적으로 `touch_room` 을 보내 방을 살려 둔다.
 * 신호가 서버의 `private.room_idle_ttl()` 이상 끊기면 pg_cron 이 방을 지운다
 * (apps/server/supabase/migrations/20261209150000_room_idle_cleanup.sql).
 */

/** 서버 `private.room_idle_ttl()` 과 같은 값이어야 한다 — activity.spec.ts 가 마이그레이션과 대조한다 */
export const ROOM_IDLE_TTL_MS = 10 * 60_000;

/**
 * 멤버 유예 시간. 한 멤버의 신호가 이 시간 이상 끊기면 pg_cron 이 그 멤버를 방에서 내보낸다 — 방장이면 먼저
 * 남은 멤버에게 방장을 넘긴다 (apps/server/supabase/migrations/20261209180000_room_member_expiry.sql).
 * 그 안에서는 새로고침 · 잠깐의 끊김 뒤에도 승인 없이 다시 들어온다.
 * 서버 `private.member_grace()` 와 같은 값이어야 한다 — activity.spec.ts 가 마이그레이션과 대조한다
 */
export const MEMBER_GRACE_MS = 5 * 60_000;

/**
 * 신호 간격. 유휴 판정 시간 · 멤버 유예 시간보다 충분히 짧아야 새로고침 · 잠깐의 끊김 · 백그라운드 탭 타이머 지연
 * (Chrome 은 숨은 탭의 타이머를 분당 1회까지 늦춘다)을 견딘다.
 */
export const ROOM_TOUCH_MS = 60_000;

/**
 * 즉시 한 번 신호를 보내고 `intervalMs` 마다 다시 보낸다. 반환값을 부르면 멈춘다.
 * 실패(거부 · 예외)는 삼킨다 — 다음 주기가 만회한다.
 */
export function startRoomTouch({
  touch,
  intervalMs = ROOM_TOUCH_MS,
}: {
  touch: () => PromiseLike<unknown>;
  intervalMs?: number;
}): () => void {
  const send = () => {
    try {
      // then 을 바로 불러 실행한다 — Promise.resolve 로 감싸면 then 호출이 마이크로태스크로 밀린다
      void touch().then(
        () => undefined,
        () => undefined,
      );
    } catch {
      // touch 가 동기적으로 던져도 타이머를 멈추지 않는다
    }
  };

  send();

  const timer = setInterval(send, intervalMs);

  return () => clearInterval(timer);
}
