'use client';

import { toast } from 'sonner';

import { track } from '@/features/analytics/track';
import { rejectSgfUpload } from '@/features/rooms/api/upload-actions';
import { loadSgfIntoRoom, SGF_LOAD_ERROR_MESSAGE } from '@/features/rooms/upload/load-sgf';

/**
 * 업로드 요청을 승인 · 적재하고 결과를 토스트로 알린다.
 * 방장 본인 업로드(`SgfUploadProvider`)와 참가자 업로드 허용(`UploadApprovalDialog`)이 같이 쓴다.
 */
export async function approveSgfUpload({
  roomId,
  requestId,
  boardSize,
  fileName,
}: {
  roomId: string;
  requestId: string;
  boardSize: number;
  fileName: string;
}) {
  const loaded = await loadSgfIntoRoom({ roomId, requestId, boardSize });

  track({ kind: 'sgf_load_result', props: { result: loaded.ok ? 'ok' : loaded.error } });

  if (loaded.ok) {
    toast.success(`${fileName} 을 불러왔습니다. (${loaded.total}수)`);

    return;
  }

  // 적재하지 못한 요청을 pending 으로 남기면 다음 업로드가 막힌다
  await rejectSgfUpload(roomId, requestId);
  toast.error(SGF_LOAD_ERROR_MESSAGE[loaded.error]);
}
