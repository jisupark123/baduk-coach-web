'use client';

import type { ReactNode } from 'react';

import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/utils/css';

type DetailDialogProps = {
  /** 버튼에 보이는 문구 */
  buttonText: string;
  /** 무엇을 자세히 보는지 — 같은 문구의 버튼이 여럿이라 스크린 리더가 구분할 수 있게 앞에 붙여 읽는다 */
  subject: string;
  title: string;
  description: string;
  /** 영상처럼 넓은 내용을 담을 때 */
  wide?: boolean;
  onOpen?: () => void;
  children: ReactNode;
};

/** 홈에서 자세한 내용을 여는 버튼과 그 내용. 내용은 서버 컴포넌트 그대로 넘겨받는다 */
export function DetailDialog({
  buttonText,
  subject,
  title,
  description,
  wide = false,
  onOpen,
  children,
}: DetailDialogProps) {
  return (
    <Dialog onOpenChange={(isOpen) => isOpen && onOpen?.()}>
      <DialogTrigger asChild>
        <Button
          variant='ghost'
          className='h-11 border border-stone-300 bg-white px-5 text-base font-bold text-stone-900 hover:bg-stone-100 hover:text-stone-900 dark:hover:bg-stone-100'
        >
          <span className='sr-only'>{subject} </span>
          {buttonText}
        </Button>
      </DialogTrigger>

      {/* 다이얼로그는 body 아래에 그려져 홈의 라이트 범위를 벗어난다 — 여기서 다시 라이트로 되돌린다 (globals.css) */}
      <DialogContent
        data-theme='light'
        className={cn(
          'max-h-[calc(100svh-2rem)] gap-6 overflow-y-auto border-stone-200 bg-white font-sans-kr break-keep text-stone-900 sm:p-8',
          wide && 'sm:max-w-4xl',
        )}
      >
        <DialogHeader className='pr-6 text-left'>
          <DialogTitle className='font-serif-kr text-2xl leading-snug font-bold'>{title}</DialogTitle>
          <DialogDescription className='text-base leading-7 text-stone-600'>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}
