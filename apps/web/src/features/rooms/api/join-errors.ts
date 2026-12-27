import type { RoomJoinFailReason } from '@/features/analytics/events/room.type';

/**
 * `requestJoin` 실패(`error`)를 사용자에게 보여 줄 문구로 바꾼다.
 * 초대 페이지(로그인 상태)와 InviteGate(게스트 참여 직후)가 같은 문구를 써야 하므로 한곳에 둔다.
 * 'use server' 파일은 async 함수만 export 할 수 있어 join-actions.ts 와 분리했다.
 */
export function joinRequestErrorMessage(error: string): string {
  return error.includes('invalid_invite')
    ? '잘못된 초대 링크입니다. 방장에게 링크를 다시 받아 주세요.'
    : '입장을 요청하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

/** 방문 기록에 남기는 실패 이유 */
export const joinRequestFailReason = (error: string): RoomJoinFailReason =>
  error.includes('invalid_invite') ? 'invalid_invite' : 'request_failed';
