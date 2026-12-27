'use client';

import { type ChangeEvent, type DragEvent, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { toast } from 'sonner';

import { LaunchAlertForm } from '@/app/_components/home/LaunchAlertForm';
import { describePrice, type Plan, planEventProps, type PlanOption } from '@/app/_components/home/lessonPlans';
import { track } from '@/features/analytics/track';
import { readSgfFile } from '@/features/reports/read-sgf-file';
import { MAX_SGF_BYTES, validateSgf } from '@/features/rooms/sgf';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/components/ui/dialog';
import { cn } from '@/shared/utils/css';

/**
 * 기보 리포트 신청 창.
 *
 * 기보 리포트는 아직 팔지 않는다. 신청하려는 사람이 얼마나 되는지 보려고 신청 직전까지만 제공한다.
 * 받은 척하지 않는다 — 마지막에 접수되지 않았다고 알린다.
 * 원하는 사람만 출시 안내를 받을 전화번호를 남긴다. 기보는 그때만 함께 저장하고, 그 전에는 브라우저 밖으로 보내지 않는다.
 */
export function ReportApplyDialog({ plan, option }: { plan: Plan; option: PlanOption }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; sgf: string } | null>(null);
  const fileName = file?.name;
  const [isInvalid, setInvalid] = useState(false);
  const [isDragOver, setDragOver] = useState(false);
  const [isSubmitted, setSubmitted] = useState(false);
  const [isAlertRequested, setAlertRequested] = useState(false);
  const price = describePrice(option);

  const planProps = planEventProps(plan, option);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) return;

    setFile(null);
    setInvalid(false);
    setDragOver(false);
    setSubmitted(false);
    setAlertRequested(false);
    track({ kind: 'report_apply_opened', props: planProps });
  };

  const checkFile = async (picked: File) => {
    // 너무 큰 파일은 읽지 않고 바로 거른다
    const content = picked.size > MAX_SGF_BYTES ? null : await readSgfFile(picked).catch(() => '');
    const error = content === null ? 'too_large' : validateSgf(picked.name, content);
    const isValid = error === null;

    if (error === 'too_large') toast.warning('파일이 1MB를 넘어요. 더 작은 파일을 올려 주세요.');

    setFile(isValid && content !== null ? { name: picked.name, sgf: content } : null);
    setInvalid(!isValid && error !== 'too_large');
    track({ kind: 'report_apply_file_checked', props: { ...planProps, result: error ?? 'ok' } });
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];

    // 같은 파일을 다시 골라도 change 가 오게 비운다
    event.target.value = '';
    if (picked) void checkFile(picked);
  };

  // dragover 를 막아야 drop 이 온다
  const handleDragOver = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLButtonElement>) => {
    // 안쪽 글자나 아이콘으로 옮겨 간 것은 나간 것이 아니다
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragOver(false);

    const picked = event.dataTransfer.files[0];

    if (picked) void checkFile(picked);
  };

  return (
    <Dialog onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size='lg' data-testid={`report-apply-${plan.id}`} className='h-12 px-5 text-base font-bold'>
          <span className='sr-only'>{plan.name} </span>
          신청하기
        </Button>
      </DialogTrigger>

      {/* 다이얼로그는 body 아래에 그려져 홈의 라이트 범위를 벗어난다 — 여기서 다시 라이트로 되돌린다 (globals.css) */}
      <DialogContent
        data-theme='light'
        // 알림을 신청한 뒤에는 설명 없이 제목만 보여 준다
        {...(isAlertRequested && { 'aria-describedby': undefined })}
        className='max-h-[calc(100svh-2rem)] gap-6 overflow-y-auto border-stone-200 bg-white font-sans-kr break-keep text-stone-900 sm:p-8'
      >
        {isSubmitted && file ? (
          <>
            <DialogHeader className='pr-6 text-left' role='status'>
              <DialogTitle className='font-serif-kr text-2xl leading-snug font-bold'>
                {isAlertRequested ? '출시하면 문자로 알려 드릴게요' : '기보 리포트는 아직 준비 중이에요!'}
              </DialogTitle>
              {!isAlertRequested && (
                <DialogDescription className='text-base leading-7 text-stone-600'>
                  이번 신청은 접수되지 않았어요. 출시할 때 문자로 알려 드릴게요.
                </DialogDescription>
              )}
            </DialogHeader>
            {isAlertRequested ? (
              <DialogClose asChild>
                <Button size='lg' data-testid='launch-alert-done' className='h-12 text-base font-bold'>
                  확인했어요
                </Button>
              </DialogClose>
            ) : (
              <LaunchAlertForm
                planId={plan.id}
                reports={option.reports}
                sgf={file.sgf}
                onDone={() => setAlertRequested(true)}
              />
            )}
          </>
        ) : (
          <>
            <DialogHeader className='pr-6 text-left'>
              <DialogTitle className='font-serif-kr text-2xl leading-snug font-bold'>
                {plan.options.length === 1 ? '기보 리포트 체험 신청' : `${plan.name} 신청`}
              </DialogTitle>
              <DialogDescription className='text-base leading-7 text-stone-600'>
                {option.reports === 1
                  ? '리포트로 받아 볼 기보를 올려 주세요.'
                  : '먼저 받아 볼 기보 1판을 올려 주세요. 나머지는 궁금한 판이 생길 때 보내면 돼요.'}
              </DialogDescription>
            </DialogHeader>

            <p className='flex items-center justify-between gap-4 rounded-xl bg-stone-100 px-5 py-4'>
              <span className='text-stone-600'>{price.includes}</span>
              <span className='text-xl font-bold'>{price.total}</span>
            </p>

            <div className='flex flex-col gap-2'>
              <input
                ref={inputRef}
                type='file'
                data-testid='report-apply-file'
                accept='.sgf'
                aria-label='기보 파일'
                className='hidden'
                onChange={handleChange}
              />
              <button
                type='button'
                onClick={() => inputRef.current?.click()}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={cn(
                  'flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-400 px-5 py-4 outline-none hover:bg-stone-50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
                  isDragOver && 'border-emerald-800 bg-emerald-50 hover:bg-emerald-50',
                )}
              >
                <FileUp aria-hidden className='size-6 text-emerald-800' />
                <span className='font-bold break-all'>{fileName || '기보 파일 올리기'}</span>
                <span className='text-sm text-stone-600'>
                  {fileName ? '다른 파일로 바꾸려면 누르거나 끌어다 놓으세요' : 'SGF 파일을 고르거나 끌어다 놓으세요'}
                </span>
              </button>
              {isInvalid && (
                <p role='alert' className='text-sm leading-6 text-red-700'>
                  기보를 읽지 못했어요. SGF 파일(.sgf)인지 확인해 주세요.
                </p>
              )}
            </div>

            <Button
              size='lg'
              data-testid='report-apply-submit'
              disabled={!file}
              className='h-12 text-base font-bold'
              onClick={() => {
                setSubmitted(true);
                track({ kind: 'report_apply_submitted', props: planProps });
              }}
            >
              신청하기
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
