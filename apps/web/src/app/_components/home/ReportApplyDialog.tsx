'use client';

import { type ChangeEvent, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';

import { describePrice, type Plan, type PlanOption } from '@/app/_components/home/lessonPlans';
import { type DemandStep, recordReportDemand } from '@/features/reports/demand';
import { readSgfFile } from '@/features/reports/read-sgf-file';
import { validateSgf } from '@/features/rooms/sgf';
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

/**
 * 기보 리포트 신청 창.
 *
 * 기보 리포트는 아직 팔지 않는다. 신청하려는 사람이 얼마나 되는지 보려고 신청 직전까지만 제공한다.
 * 받은 척하지 않는다 — 마지막에 접수되지 않았다고 알리고, 고른 기보는 브라우저 밖으로 보내지 않는다.
 */
export function ReportApplyDialog({ plan, option }: { plan: Plan; option: PlanOption }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [isInvalid, setInvalid] = useState(false);
  const [isSubmitted, setSubmitted] = useState(false);
  const price = describePrice(option);

  const record = (step: DemandStep) => void recordReportDemand(plan.id, option.reports, step);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) return;

    setFileName('');
    setInvalid(false);
    setSubmitted(false);
    record('open');
  };

  const checkFile = async (file: File) => {
    const isValid = await readSgfFile(file).then(
      (content) => validateSgf(file.name, content) === null,
      () => false,
    );

    setFileName(isValid ? file.name : '');
    setInvalid(!isValid);
    record(isValid ? 'file' : 'file_invalid');
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    // 같은 파일을 다시 골라도 change 가 오게 비운다
    event.target.value = '';
    if (file) void checkFile(file);
  };

  return (
    <Dialog onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button size='lg' className='h-12 px-5 text-base font-bold'>
          <span className='sr-only'>{plan.name} </span>
          신청하기
        </Button>
      </DialogTrigger>

      {/* 다이얼로그는 body 아래에 그려져 홈의 라이트 범위를 벗어난다 — 여기서 다시 라이트로 되돌린다 (globals.css) */}
      <DialogContent
        data-theme='light'
        className='max-h-[calc(100svh-2rem)] gap-6 overflow-y-auto border-stone-200 bg-white font-sans-kr break-keep text-stone-900 sm:p-8'
      >
        {isSubmitted ? (
          <>
            <DialogHeader className='pr-6 text-left' role='status'>
              <DialogTitle className='font-serif-kr text-2xl leading-snug font-bold'>
                기보 리포트는 아직 준비하고 있어요
              </DialogTitle>
              <DialogDescription className='text-base leading-7 text-stone-600'>
                그래서 이번 신청은 접수되지 않았고, 내실 금액도 없어요. 고른 기보는 저장하지 않았어요. 얼마나 많은 분이
                찾는지 알고 싶어 신청 과정을 먼저 열어 두었고, 이용한 횟수만 이름 없이 세고 있어요.
              </DialogDescription>
            </DialogHeader>
            <DialogClose asChild>
              <Button size='lg' className='h-12 text-base font-bold'>
                확인했어요
              </Button>
            </DialogClose>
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
                accept='.sgf'
                aria-label='기보 파일'
                className='hidden'
                onChange={handleChange}
              />
              <button
                type='button'
                onClick={() => inputRef.current?.click()}
                className='flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-stone-400 px-5 py-4 outline-none hover:bg-stone-50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
              >
                <FileUp aria-hidden className='size-6 text-emerald-800' />
                <span className='font-bold break-all'>{fileName || '기보 파일 올리기'}</span>
                <span className='text-sm text-stone-600'>
                  {fileName ? '다른 파일로 바꾸려면 누르세요' : 'SGF 파일, 1MB 이하'}
                </span>
              </button>
              {isInvalid && (
                <p role='alert' className='text-sm leading-6 text-red-700'>
                  기보를 읽지 못했어요. 1MB 이하의 SGF 파일(.sgf)인지 확인해 주세요.
                </p>
              )}
            </div>

            <Button
              size='lg'
              disabled={!fileName}
              className='h-12 text-base font-bold'
              onClick={() => {
                setSubmitted(true);
                record('submit');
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
