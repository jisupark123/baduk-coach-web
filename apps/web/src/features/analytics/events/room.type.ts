import type { SgfValidationError } from '@/features/rooms/sgf';
import type { SgfLoadError } from '@/features/rooms/upload/load-sgf';

export type RoomJoinFailReason = 'guest_disabled' | 'guest_failed' | 'invalid_invite' | 'request_failed';

/**
 * 복기실. 방은 비면 지워지므로 썼다는 사실이 여기에만 남는다.
 * 방 ID · 초대 토큰 · 닉네임 · 기보는 싣지 않는다. 방에 머문 시간은 `page_left` 로 본다.
 */
export type RoomEventProps = {
  /** 방 만들기를 눌렀다. 만들어졌으면 `room_entered` 가 이어진다 */
  room_create_submitted: { board_size: number };
  room_create_failed: { reason: 'guest' | 'other' };

  /** 초대 화면에서 게스트로 참여하기를 눌렀다 */
  guest_join_clicked: Record<string, never>;
  /** 입장을 요청하지 못했다 */
  room_join_failed: { reason: RoomJoinFailReason };
  /** 방장의 승인을 기다리는 화면을 보았다. 초대 링크와 재입장 요청 모두 센다 (`path` 로 가른다) */
  room_join_waiting: Record<string, never>;
  /** 기다린 끝의 결과. 오지 않으면 기다리다 떠난 것이다 */
  room_join_result: { result: 'approved' | 'rejected'; wait_ms: number };

  /** 방 화면이 열렸다. 새로고침하면 다시 센다 */
  room_entered: { role: 'owner' | 'editor' | 'viewer'; member_count: number; board_size: number };
  invite_link_copied: Record<string, never>;
  /** 기보를 올린 결과. `submitted` 면 방장이 승인할 차례다 (방장이 올렸으면 바로 불러온다) */
  sgf_upload_result: { is_owner: boolean; result: 'submitted' | 'already_pending' | 'failed' | SgfValidationError };
  /** 승인된 기보를 판에 불러온 결과. 방장에게서만 온다 */
  sgf_load_result: { result: 'ok' | SgfLoadError };
  /** 놓아보기를 시작했다. 시작한 사람에게서만 온다 */
  variation_started: Record<string, never>;
};
