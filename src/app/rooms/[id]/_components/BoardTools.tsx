'use client';

import { useTransition } from 'react';
import { Pencil, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { setRoomEditMode } from '@/features/rooms/api/actions';
import { useRoomState } from '@/features/rooms/realtime/RoomStateProvider';
import { useSgfUpload } from '@/features/rooms/upload/SgfUploadProvider';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/**
 * 바둑판 도구 — 착수 토글 · SGF 업로드.
 *
 * 착수 토글은 **방장만** 바꿀 수 있다. 참가자에게는 현재 상태만 배지로 보인다.
 * 켜져 있으면 판 클릭이 "수순 넘기기"에서 "착수"로 바뀌므로, 상태가 드러나야 한다.
 */
export function BoardTools() {
  const { roomId, room, isOwner, patchRoom, syncRoom } = useRoomState();
  const { canUpload, isBusy, pickFile } = useSgfUpload();
  const [isPending, startTransition] = useTransition();

  const toggleEditMode = () => {
    const next = !room.editMode;

    patchRoom({ editMode: next }); // 낙관적 — 방장 본인 화면부터 바꾼다

    startTransition(async () => {
      const result = await setRoomEditMode(roomId, next);

      if (result.ok) return;

      await syncRoom();
      toast.error('착수 모드를 바꾸지 못했습니다.');
    });
  };

  return (
    <div className='flex flex-col gap-3 border-b border-border p-4'>
      <div className='text-xs tracking-tight text-muted-foreground uppercase'>바둑판 도구</div>

      {isOwner ? (
        <Button
          size='sm'
          variant={room.editMode ? 'default' : 'secondary'}
          disabled={isPending}
          onClick={toggleEditMode}
          className={cn('h-9 w-full rounded-xl', room.editMode && 'bg-sky-500 text-white hover:bg-sky-600')}
        >
          <Pencil className='size-4' />
          {room.editMode ? '착수 모드 켜짐' : '착수 모드 꺼짐'}
        </Button>
      ) : (
        room.editMode && (
          <div className='flex h-9 items-center justify-center gap-2 rounded-xl bg-sky-500/15 text-sm font-medium text-sky-400'>
            <Pencil className='size-4' />
            착수 가능
          </div>
        )
      )}

      <Button
        size='sm'
        variant='secondary'
        disabled={!canUpload || isBusy}
        onClick={pickFile}
        className='h-9 w-full rounded-xl'
      >
        <Upload className='size-4' />
        {isBusy ? '올리는 중…' : 'SGF 업로드'}
      </Button>

      {room.editMode && (
        <p className='text-xs text-muted-foreground'>
          판을 클릭하면 착수합니다. 중간 위치에서 두면 뒤 수순이 지워집니다.
        </p>
      )}
    </div>
  );
}
