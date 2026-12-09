'use client';

import { useTransition } from 'react';

import { rejectSgfUpload } from '@/features/rooms/api/upload-actions';
import { approveSgfUpload } from '@/features/rooms/upload/approve-sgf';
import { SgfFileName } from '@/features/rooms/upload/SgfFileName';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { runAction } from '@/shared/utils/run-action';

export type PendingUpload = {
  id: string;
  fileName: string;
  requesterId: string;
  requesterNickname: string;
};

type UploadApprovalDialogProps = {
  roomId: string;
  /** 파싱한 기보의 판 크기가 이 방과 같아야 좌표가 맞는다 */
  boardSize: number;
  pending: PendingUpload;
  /** 이미 기보가 올라와 있는 방인지 — 경고 문구가 달라진다 */
  hasExistingGame: boolean;
};

/**
 * 방장에게만 뜨는 새 기보 업로드 승인 다이얼로그.
 * 다른 참가자는 드롭존 자리에서 "검토 중" 안내를 본다.
 */
export function UploadApprovalDialog({ roomId, boardSize, pending, hasExistingGame }: UploadApprovalDialogProps) {
  const [busy, startTransition] = useTransition();

  const reject = () =>
    startTransition(async () => {
      await runAction(() => rejectSgfUpload(roomId, pending.id), '요청을 거부하지 못했습니다.');
    });

  // 허용 = 승인 표시 + board_ops 적재. 둘이 갈라지면 "허용했는데 판이 그대로"가 된다
  const approve = () =>
    startTransition(async () => {
      await approveSgfUpload({ roomId, requestId: pending.id, boardSize, fileName: pending.fileName });
    });

  return (
    <Dialog open>
      <DialogContent showCloseButton={false} className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>새 파일 업로드 요청</DialogTitle>
          <DialogDescription>
            <span className='font-medium text-sky-500'>{pending.requesterNickname}</span>님이 새로운 SGF 파일을
            업로드하려고 합니다.
          </DialogDescription>
        </DialogHeader>

        <SgfFileName fileName={pending.fileName} />

        <p className='text-sm text-muted-foreground'>
          {hasExistingGame
            ? '허용하시면 현재 복기가 중단되고 새 파일로 대체됩니다.'
            : '허용하시면 이 기보로 복기를 시작합니다.'}
        </p>

        <DialogFooter>
          <Button variant='outline' disabled={busy} onClick={reject}>
            거부
          </Button>
          <Button disabled={busy} className='bg-sky-500 text-white hover:bg-sky-600' onClick={approve}>
            허용
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
