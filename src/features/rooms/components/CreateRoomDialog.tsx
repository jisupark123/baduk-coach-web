'use client';

import { ArrowRight, Plus } from 'lucide-react';

import { createRoom } from '@/features/rooms/api/actions';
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
import { Input } from '@/shared/components/ui/input';

/**
 * 복기실 생성.
 * 방 목록 화면을 두지 않기로 했으므로(확정 사항) 생성 진입점은 여기 하나다.
 * 기보는 방을 만든 뒤 방 안에서 올린다.
 */
export function CreateRoomDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size='lg' className='h-12 border-0 px-8 text-base shadow-none transition-all hover:shadow-lg'>
          복기 도구 시작하기 <ArrowRight className='ml-2 h-4 w-4' />
        </Button>
      </DialogTrigger>

      <DialogContent className='sm:max-w-md'>
        <form action={createRoom} className='flex flex-col gap-6'>
          <DialogHeader>
            <DialogTitle>새 복기실</DialogTitle>
            <DialogDescription>방을 만들면 바로 입장합니다. 초대 링크는 방 안에서 복사하세요.</DialogDescription>
          </DialogHeader>

          <div className='flex flex-col gap-4'>
            <div className='flex flex-col gap-2'>
              <label htmlFor='title' className='text-xs tracking-tight text-muted-foreground uppercase'>
                이름
              </label>
              <Input id='title' name='title' maxLength={40} placeholder='비워두면 “새 복기실”' />
            </div>

            <div className='flex flex-col gap-2'>
              <label htmlFor='boardSize' className='text-xs tracking-tight text-muted-foreground uppercase'>
                판 크기
              </label>
              <select
                id='boardSize'
                name='boardSize'
                defaultValue='19'
                className='h-9 rounded-md border border-border bg-background px-3 text-sm outline-none focus-visible:border-sky-500'
              >
                <option value='19'>19줄</option>
                <option value='13'>13줄</option>
                <option value='9'>9줄</option>
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button type='submit' className='gap-2'>
              <Plus className='size-4' />
              만들기
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
