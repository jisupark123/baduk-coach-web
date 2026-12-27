'use client';

import { type FormEvent, useTransition } from 'react';
import { ArrowRight, ChevronDown, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

import { track } from '@/features/analytics/track';
import { createRoom } from '@/features/rooms/api/actions';
import { BOARD_SIZES, DEFAULT_BOARD_SIZE } from '@/features/rooms/types';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';
import { roomPath } from '@/shared/utils/paths';

/**
 * 복기실 생성.
 * 회원에게는 방 목록 화면을 두지 않는다(확정 사항). 방을 만드는 곳은 모두 이 다이얼로그를 쓴다.
 * 기보는 방을 만든 뒤 방 안에서 올린다.
 */
export function CreateRoomDialog({
  compact = false,
}: {
  /** 머리글처럼 좁은 자리에 두는 작은 버튼 */ compact?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const boardSize = Number(new FormData(event.currentTarget).get('boardSize'));

    track({ kind: 'room_create_submitted', props: { board_size: boardSize } });
    startTransition(async () => {
      const result = await createRoom(boardSize).catch(() => ({ ok: false as const, error: 'other' as const }));

      if (result.ok) {
        router.push(roomPath(result.roomId));

        return;
      }

      track({ kind: 'room_create_failed', props: { reason: result.error } });
      toast.error(
        result.error === 'guest'
          ? '게스트는 복기실을 만들 수 없어요. 로그인 후 다시 시도해 주세요.'
          : '복기실을 만들지 못했어요. 다시 시도해 주세요.',
      );
    });
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        {compact ? (
          <Button data-testid='create-room-open' variant='outline' size='sm'>
            복기 도구 시작하기
          </Button>
        ) : (
          <Button
            data-testid='create-room-open'
            size='lg'
            className='h-12 border-0 px-8 text-base shadow-none transition-all hover:shadow-lg'
          >
            복기 도구 시작하기 <ArrowRight className='ml-2 h-4 w-4' />
          </Button>
        )}
      </DialogTrigger>

      <DialogContent className='sm:max-w-md'>
        <form onSubmit={handleSubmit} className='flex flex-col gap-6'>
          <DialogHeader>
            <DialogTitle>새 복기실</DialogTitle>
            <DialogDescription>방을 만들면 바로 입장해요. 초대 링크는 방 안에서 복사하세요.</DialogDescription>
          </DialogHeader>

          <div className='flex flex-col gap-4'>
            <div className='flex flex-col gap-2'>
              <label htmlFor='boardSize' className='text-xs tracking-tight text-muted-foreground uppercase'>
                판 크기
              </label>
              {/* 브라우저 기본 화살표는 오른쪽 끝에 붙고 여백을 줄 수 없어, 숨기고 직접 그린다 */}
              <div className='relative'>
                <select
                  id='boardSize'
                  data-testid='create-room-size'
                  name='boardSize'
                  defaultValue={String(DEFAULT_BOARD_SIZE)}
                  className='h-9 w-full appearance-none rounded-md border border-border bg-background pr-10 pl-3 text-sm outline-none focus-visible:border-sky-500'
                >
                  {BOARD_SIZES.map((size) => (
                    <option key={size} value={String(size)}>
                      {size}줄
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden
                  className='pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground'
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button data-testid='create-room-submit' type='submit' disabled={isPending} className='gap-2'>
              <Plus className='size-4' />
              만들기
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
