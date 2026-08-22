import type { RoomMemberWithProfile } from '@/features/rooms/types';

export type PermissionContext = {
  /** 방장이 제어권을 잠갔는가 */
  locked: boolean;
  /** 내가 방장인가 */
  isOwner: boolean;
  /** room_members.role */
  role: RoomMemberWithProfile['role'];
};

/**
 * 판을 조작할 수 있는가 — 착수 · 되감기 · 재생 위치 이동의 공통 관문.
 *
 * SQL 의 private.can_edit_board() 와 **같은 판정**이다.
 * 서버(RLS)가 최종 권한이고 이 함수는 UI 를 미리 비활성화하기 위한 사본이다.
 * 둘이 어긋나면 눌리는 버튼이 서버에서 조용히 실패한다.
 */
export function canPlay({ locked, isOwner, role }: PermissionContext): boolean {
  if (role !== 'editor') return false;

  return !locked || isOwner;
}

/** SGF 업로드 요청을 보낼 수 있는가. 잠금 중에는 방장만. */
export function canRequestUpload(context: PermissionContext): boolean {
  return canPlay(context);
}

/** 잠금 토글 · 초대 링크 재발급 · 위임 · 추방 — 방장 전용 */
export function canManageRoom({ isOwner }: PermissionContext): boolean {
  return isOwner;
}
