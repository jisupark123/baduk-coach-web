import type { Tables } from '@/shared/lib/supabase/database.types';

export type Room = Tables<'rooms'>;
export type RoomMember = Tables<'room_members'>;
export type RoomInvite = Tables<'room_invites'>;
export type RoomUploadRequest = Tables<'room_upload_requests'>;

/** 선택 가능한 판 크기 */
export const BOARD_SIZES = [19, 13, 9] as const;
export type BoardSize = (typeof BOARD_SIZES)[number];

/** 방당 동시 접속 상한. SQL 의 private.max_room_members() 와 맞춘다. */
export const MAX_ROOM_MEMBERS = 5;

/** 멤버 + 표시용 프로필. 사이드바 아바타 스택이 쓰는 형태 */
export type RoomMemberWithProfile = {
  userId: string;
  nickname: string;
  avatarUrl: string | null;
  /** room_members.color — 커서 · 아바타 테두리 · 변화도 돌 링이 모두 같은 값을 쓴다 */
  color: string;
  role: string;
  isOwner: boolean;
};

/** 목록 화면 한 줄 */
export type RoomListItem = {
  id: string;
  title: string;
  boardSize: number;
  memberCount: number;
  isOwner: boolean;
  createdAt: string;
};

/**
 * 방 채널 토픽. SQL 의 public.room_topic() 과 문자열이 **정확히** 일치해야 한다.
 * 어긋나면 트리거가 쏜 broadcast 를 클라이언트가 영영 못 받는다.
 */
export const roomTopic = (roomId: string) => `room:${roomId}`;
