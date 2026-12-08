/**
 * 보기 전용(`rooms.edit_mode = false`)과 놓아보기(`rooms.variation_session_id`)를 동시에 켤 수 없게 하는
 * DB 행 제약의 이름. 위반 시 Postgres 오류 메시지에 이 이름이 실려 온다 — SQL 과 이름이 일치해야 한다.
 */
export const MODE_EXCLUSIVE_CONSTRAINT = 'rooms_mode_exclusive';

/** 쓰기 실패가 두 모드 동시 활성 금지에 걸린 것인가 */
export function isModeConflict(message: string | null | undefined) {
  return message?.includes(MODE_EXCLUSIVE_CONSTRAINT) ?? false;
}
