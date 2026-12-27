'use client';

import { type FormEvent, useState } from 'react';
import Link from 'next/link';

import { Button } from '@/shared/components/ui/button';
import { DialogClose } from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';

type LaunchAlertFormProps = {
  planId: string;
  reports: number;
  /** 신청 창에서 올린 기보의 원문 */
  sgf: string;
  onDone: () => void;
};

/** 기보 리포트가 출시되면 문자를 받을 전화번호를 남기는 양식. 올린 기보는 이때 함께 저장한다. 남기지 않고 닫아도 된다 */
export function LaunchAlertForm({ planId, reports, sgf, onDone }: LaunchAlertFormProps) {
  const [error, setError] = useState<'phone' | 'failed' | null>(null);
  const [isPending, setPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const phone = String(new FormData(event.currentTarget).get('phone'));

    setError(null);
    setPending(true);
    try {
      // 홈의 첫 화면에 Supabase 클라이언트가 실리지 않게 보낼 때 불러온다
      const { submitLaunchAlert } = await import('@/features/reports/api/launch-alert-actions');
      const result = await submitLaunchAlert({ phone, planId, reports, sgf });

      if (result.ok) onDone();
      else setError(result.error);
    } catch {
      setError('failed');
    } finally {
      setPending(false);
    }
  };

  return (
    <form className='flex flex-col gap-5' onSubmit={(event) => void handleSubmit(event)}>
      <div className='flex flex-col gap-2'>
        <label htmlFor='launch-alert-phone' className='text-sm font-bold'>
          전화번호
        </label>
        <Input
          id='launch-alert-phone'
          name='phone'
          data-testid='launch-alert-phone'
          type='tel'
          required
          autoComplete='tel'
          placeholder='예: 010-1234-5678'
          aria-invalid={error === 'phone'}
          aria-describedby={error === 'phone' ? 'launch-alert-error' : undefined}
          className='h-12 border-stone-400 bg-white dark:bg-white'
        />
        {error && (
          <p id='launch-alert-error' role='alert' className='text-sm leading-6 text-red-700'>
            {error === 'phone'
              ? '휴대폰 번호를 확인해 주세요.'
              : '전화번호를 남기지 못했어요. 잠시 뒤에 다시 시도해 주세요.'}
          </p>
        )}
      </div>

      <div className='flex flex-col gap-2'>
        <label className='flex cursor-pointer items-start gap-3 leading-6'>
          <input
            type='checkbox'
            required
            data-testid='launch-alert-agree'
            aria-describedby='launch-alert-privacy'
            className='mt-0.5 size-5 shrink-0 cursor-pointer accent-emerald-800'
          />
          만 14세 이상이고, 출시 안내를 위한 전화번호·기보 수집과 문자 수신에 동의해요
        </label>
        <p id='launch-alert-privacy' className='pl-8 text-sm leading-6 text-stone-600'>
          올린 기보를 전화번호와 함께 저장하고, 늦어도 6개월 안에 지워요.{' '}
          <Link href='/privacy' target='_blank' className='underline underline-offset-4'>
            개인정보 처리방침
          </Link>
        </p>
      </div>

      <div className='flex flex-col gap-2'>
        <Button
          type='submit'
          size='lg'
          data-testid='launch-alert-submit'
          disabled={isPending}
          className='h-12 text-base font-bold'
        >
          출시 알림 받기
        </Button>
        <DialogClose asChild>
          <Button type='button' variant='ghost' size='lg' className='h-12 text-base'>
            괜찮아요
          </Button>
        </DialogClose>
      </div>
    </form>
  );
}
