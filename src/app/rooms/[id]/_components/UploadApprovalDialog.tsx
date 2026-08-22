'use client';

import { useTransition } from 'react';

import { approveSgfUpload, rejectSgfUpload } from '@/features/rooms/api/upload-actions';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';

export type PendingUpload = {
  id: string;
  fileName: string;
  requesterId: string;
  requesterNickname: string;
};

type UploadApprovalDialogProps = {
  roomId: string;
  pending: PendingUpload;
  /** 이미 기보가 올라와 있는 방인지 — 경고 문구가 달라진다 */
  hasExistingGame: boolean;
};

/**
 * 방장에게만 뜨는 새 기보 업로드 승인 다이얼로그.
 * 다른 참가자는 드롭존 자리에서 "검토 중" 안내를 본다.
 */
export function UploadApprovalDialog({ roomId, pending, hasExistingGame }: UploadApprovalDialogProps) {
  const [busy, startTransition] = useTransition();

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

        <div className='flex flex-col gap-1 rounded-lg border border-border bg-muted/40 p-3'>
          <span className='text-xs text-muted-foreground'>파일명</span>
          <span className='font-mono text-sm break-all'>{pending.fileName}</span>
        </div>

        <p className='text-sm text-muted-foreground'>
          {hasExistingGame
            ? '허용하시면 현재 복기가 중단되고 새 파일로 대체됩니다.'
            : '허용하시면 이 기보로 복기를 시작합니다.'}
        </p>

        <DialogFooter>
          <Button
            variant='outline'
            disabled={busy}
            onClick={() => startTransition(() => rejectSgfUpload(roomId, pending.id).then(() => undefined))}
          >
            거부
          </Button>
          <Button
            disabled={busy}
            className='bg-sky-500 text-white hover:bg-sky-600'
            onClick={() => startTransition(() => approveSgfUpload(roomId, pending.id).then(() => undefined))}
          >
            허용
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
