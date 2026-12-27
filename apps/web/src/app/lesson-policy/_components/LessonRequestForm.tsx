'use client';

import { type FormEvent, useRef, useState } from 'react';
import Link from 'next/link';

import { track } from '@/features/analytics/track';
import { type LessonRequestError, submitLessonRequest } from '@/features/lesson-requests/api/actions';
import {
  LESSON_REQUEST_KINDS,
  LESSON_REQUEST_LIMITS,
  type LessonRequestKind,
} from '@/features/lesson-requests/lesson-request';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

const FIELD_LABEL = 'text-sm font-bold text-stone-900';
const FIELD = 'h-12 border-stone-400 bg-white dark:bg-white';

const ERROR_MESSAGE: Record<LessonRequestError, string> = {
  phone: '전화번호를 확인해 주세요.',
  invalid: '이름과 수업을 적었는지, 너무 길게 적은 칸이 없는지 확인해 주세요.',
  failed: '요청을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.',
};

/** 양식이 완료 안내로 바뀌면 초점도 옮겨, 화면 낭독기와 키보드가 자리를 잃지 않게 한다 */
const focusOnMount = (element: HTMLElement | null) => element?.focus();

/** 수업 변경·취소·환불 요청 양식. 받은 요청은 관리 화면(/admin/lesson-requests)에서 본다 */
export function LessonRequestForm() {
  const isStartedRef = useRef(false);
  const [isSubmitted, setSubmitted] = useState(false);
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<LessonRequestError | null>(null);

  const handleFirstChange = () => {
    if (isStartedRef.current) return;

    isStartedRef.current = true;
    track({ kind: 'lesson_request_form_started', props: {} });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (name: string) => String(data.get(name) ?? '');

    const kind = read('kind') as LessonRequestKind;
    const trackResult = (outcome: 'submitted' | LessonRequestError) =>
      track({ kind: 'lesson_request_submit_result', props: { request_kind: kind, result: outcome } });

    setError(null);
    setPending(true);
    try {
      const result = await submitLessonRequest({
        kind,
        name: read('name'),
        phone: read('phone'),
        lesson: read('lesson'),
        detail: read('detail'),
      });

      trackResult(result.ok ? 'submitted' : result.error);
      if (result.ok) {
        setSubmitted(true);
      } else {
        setError(result.error);
        if (result.error === 'phone') form.querySelector<HTMLInputElement>('[name="phone"]')?.focus();
      }
    } catch {
      trackResult('failed');
      setError('failed');
    } finally {
      setPending(false);
    }
  };

  if (isSubmitted) {
    return (
      <div
        ref={focusOnMount}
        tabIndex={-1}
        data-testid='lesson-request-done'
        className='rounded-2xl border border-stone-200 bg-white p-5 outline-none sm:p-7'
      >
        <h3 className='text-lg font-bold text-stone-900'>요청을 받았어요</h3>
        <p className='mt-2'>남겨 주신 번호로 연락드려 확인한 뒤 처리할게요.</p>
      </div>
    );
  }

  return (
    <form
      className='flex flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-5 sm:p-7'
      onChange={handleFirstChange}
      onSubmit={(event) => void handleSubmit(event)}
    >
      <fieldset>
        <legend className={FIELD_LABEL}>무엇을 요청하시나요?</legend>
        <div className='mt-2 flex flex-wrap gap-x-6 gap-y-2'>
          {LESSON_REQUEST_KINDS.map(({ value, label }) => (
            <label key={value} className='flex cursor-pointer items-center gap-2 py-1.5'>
              <input
                type='radio'
                name='kind'
                value={value}
                required
                data-testid={`lesson-request-kind-${value}`}
                className='size-5 cursor-pointer accent-emerald-800'
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <div className='flex flex-col gap-2'>
        <label htmlFor='lesson-request-name' className={FIELD_LABEL}>
          이름
        </label>
        <Input
          id='lesson-request-name'
          name='name'
          data-testid='lesson-request-name'
          required
          maxLength={LESSON_REQUEST_LIMITS.name}
          autoComplete='name'
          className={FIELD}
        />
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='lesson-request-phone' className={FIELD_LABEL}>
          전화번호
        </label>
        <Input
          id='lesson-request-phone'
          name='phone'
          type='tel'
          required
          autoComplete='tel'
          data-testid='lesson-request-phone'
          aria-invalid={error === 'phone'}
          aria-describedby={error === 'phone' ? 'lesson-request-error' : undefined}
          placeholder='예: 010-1234-5678'
          className={FIELD}
        />
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='lesson-request-lesson' className={FIELD_LABEL}>
          어떤 수업인가요?
        </label>
        <Input
          id='lesson-request-lesson'
          name='lesson'
          data-testid='lesson-request-lesson'
          required
          maxLength={LESSON_REQUEST_LIMITS.lesson}
          placeholder='예: 1월 5일 저녁 8시 복기 레슨'
          className={FIELD}
        />
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='lesson-request-detail' className={FIELD_LABEL}>
          희망 일시나 사유 <span className='font-normal text-stone-600'>(선택)</span>
        </label>
        <textarea
          id='lesson-request-detail'
          name='detail'
          data-testid='lesson-request-detail'
          maxLength={LESSON_REQUEST_LIMITS.detail}
          rows={3}
          aria-describedby='lesson-request-detail-hint'
          placeholder='예: 같은 주 토요일 오전으로 옮기고 싶어요'
          className='rounded-md border border-stone-400 bg-white px-3 py-3 text-base text-stone-900 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
        />
        <p id='lesson-request-detail-hint' className='text-sm leading-6 text-stone-600'>
          병명 같은 자세한 건강 정보나 계좌번호는 적지 마세요.
        </p>
      </div>

      <p className='text-sm leading-6 text-stone-600'>
        적은 내용은 요청을 확인하고 처리하는 데만 써요.{' '}
        <Link href='/privacy' target='_blank' className='underline underline-offset-4'>
          개인정보 처리방침
        </Link>
      </p>

      {error && (
        <p id='lesson-request-error' role='alert' className='text-sm leading-6 text-red-700'>
          {ERROR_MESSAGE[error]}
        </p>
      )}

      <Button
        type='submit'
        size='lg'
        data-testid='lesson-request-submit'
        disabled={isPending}
        className='h-12 text-base font-bold'
      >
        요청 보내기
      </Button>
    </form>
  );
}
