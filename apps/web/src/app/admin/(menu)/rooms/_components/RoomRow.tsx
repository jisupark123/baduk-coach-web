'use client';

import Link from 'next/link';
import { toast } from 'sonner';

import { DeleteDialog } from '@/app/admin/_components/DeleteDialog';
import { deleteRoomAsAdmin } from '@/features/rooms/api/admin-actions';
import type { AdminRoom } from '@/features/rooms/api/admin-queries';
import { Button } from '@/shared/components/ui/button';
import { roomPath } from '@/shared/utils/paths';

type RoomRowProps = { room: AdminRoom; createdLabel: string; activeLabel: string };

export function RoomRow({ room, createdLabel, activeLabel }: RoomRowProps) {
  const { id, ownerNickname, boardSize, memberCount, isMember } = room;
  const name = `${ownerNickname}님의 방`;

  const remove = async () => {
    // 요청 자체가 실패한 경우(연결 끊김 등)도 같은 안내로 알린다
    const { ok } = await deleteRoomAsAdmin(id).catch(() => ({ ok: false }));

    if (!ok) toast.error('방을 지우지 못했어요. 잠시 뒤에 다시 해 주세요.');

    return ok;
  };

  return (
    <li
      data-testid={`room-row-${id}`}
      className='flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-stone-200 bg-white p-5'
    >
      <div className='min-w-0 flex-1 basis-60'>
        <p className='font-bold wrap-break-word'>{name}</p>
        <p className='mt-1 text-sm text-stone-600'>
          {boardSize}줄 · 참가자 {memberCount}명 · {createdLabel} 개설 · 마지막 활동 {activeLabel}
        </p>
      </div>
      <div className='flex items-center gap-2'>
        {isMember && (
          <Button asChild variant='outline' size='sm'>
            <Link href={roomPath(id)}>들어가기</Link>
          </Button>
        )}
        <DeleteDialog
          label={`${name} 삭제`}
          title='복기방을 삭제할까요?'
          description={`${name}에 있는 참가자 ${memberCount}명의 수업이 끝나고, 둔 수순은 되돌릴 수 없어요.`}
          onDelete={remove}
        />
      </div>
    </li>
  );
}
