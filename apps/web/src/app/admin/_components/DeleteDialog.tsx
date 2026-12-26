'use client';

import { useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';

import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';

type DeleteDialogProps = {
  /** 휴지통 버튼의 이름 */
  label: string;
  title: string;
  description: string;
  /** 지웠으면 true. 실패를 알리는 것은 부르는 쪽이 한다 */
  onDelete: () => Promise<boolean>;
};

/** 휴지통 버튼과 삭제 확인창 */
export function DeleteDialog({ label, title, description, onDelete }: DeleteDialogProps) {
  const [isOpen, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const remove = () => {
    startTransition(async () => {
      if (await onDelete()) setOpen(false);
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button data-testid='delete-open' variant='ghost' size='icon-sm' aria-label={label}>
          <Trash2 />
        </Button>
      </DialogTrigger>
      {/* 다이얼로그는 body 아래에 그려져 이 화면의 라이트 범위를 벗어난다 (globals.css) */}
      <DialogContent data-theme='light' className='border-stone-200 bg-white font-sans-kr break-keep text-stone-900'>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant='outline'>취소</Button>
          </DialogClose>
          <Button
            data-testid='delete-confirm'
            variant='destructive'
            className='dark:bg-destructive'
            disabled={isPending}
            onClick={remove}
          >
            삭제
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
