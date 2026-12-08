'use client';

import { Upload } from 'lucide-react';

import { useSgfUpload } from '@/features/rooms/upload/SgfUploadProvider';
import { Button } from '@/shared/components/ui/button';

/**
 * 바둑판 도구 — SGF 업로드.
 *
 * 판 클릭의 의미를 바꾸는 보기 전용 · 놓아보기는 `BoardModeTools` 가 한 묶음으로 맡는다.
 */
export function BoardTools() {
  const { canUpload, isBusy, pickFile } = useSgfUpload();

  return (
    <div className='flex flex-col gap-3 border-b border-border p-4'>
      <div className='text-xs tracking-tight text-muted-foreground uppercase'>바둑판 도구</div>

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
    </div>
  );
}
