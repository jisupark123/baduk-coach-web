'use client';

import { type FormEvent, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';

import { useLessonChoice } from '@/app/_components/home/LessonChoiceProvider';
import { LESSON_CHOICES } from '@/app/_components/home/lessonPlans';
import { track } from '@/features/analytics/track';
import type { ConsultError } from '@/features/consults/api/actions';
import { CONSULT_LIMITS } from '@/features/consults/consult';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

const FIELD_LABEL = 'text-sm font-bold text-stone-900';
const OPTIONAL = 'font-normal text-stone-600';

const ERROR_MESSAGE: Record<ConsultError, string> = {
  phone: '전화번호를 확인해 주세요.',
  invalid: '이름을 적었는지, 너무 길게 적은 칸이 없는지 확인해 주세요.',
  failed: '신청을 보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.',
};

/** 양식이 완료 안내로 바뀌면 초점도 옮겨, 화면 낭독기와 키보드가 자리를 잃지 않게 한다 */
const focusOnMount = (element: HTMLElement | null) => element?.focus();

/** 과외 상담 신청 양식. 받은 신청은 관리 화면(/admin/consults)에서 본다 */
export function ConsultForm() {
  const isStartedRef = useRef(false);
  const [isSubmitted, setSubmitted] = useState(false);
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<ConsultError | null>(null);
  const { choice, setChoice } = useLessonChoice();

  const handleFirstChange = () => {
    if (isStartedRef.current) return;

    isStartedRef.current = true;
    track({ kind: 'consult_form_started', props: {} });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);
    const read = (name: string) => String(data.get(name) ?? '');

    const trackResult = (outcome: 'submitted' | ConsultError) =>
      track({ kind: 'consult_submit_result', props: { result: outcome } });

    setError(null);
    setPending(true);
    try {
      // 홈의 첫 화면에 Supabase 클라이언트가 실리지 않게 보낼 때 불러온다
      const { submitConsult } = await import('@/features/consults/api/actions');
      const result = await submitConsult({
        name: read('name'),
        phone: read('phone'),
        lesson: read('lesson'),
        rank: read('rank'),
        availableTime: read('availableTime'),
        wish: read('wish'),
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
        data-testid='consult-done'
        className='flex flex-col gap-3 self-start rounded-2xl border border-stone-200 bg-white p-6 outline-none sm:p-9'
      >
        <h3 className='font-serif-kr text-2xl font-bold text-stone-900'>상담 신청이 완료되었어요</h3>
        <p className='leading-7 text-stone-600'>남겨 주신 번호로 연락드릴게요.</p>
      </div>
    );
  }

  return (
    <form
      className='flex flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-6 sm:p-9'
      onChange={handleFirstChange}
      onSubmit={(event) => void handleSubmit(event)}
    >
      <h3 className='font-serif-kr text-2xl font-bold text-stone-900'>무료 상담 신청</h3>

      <div className='flex flex-col gap-2'>
        <label htmlFor='consult-name' className={FIELD_LABEL}>
          이름
        </label>
        <Input
          id='consult-name'
          name='name'
          data-testid='consult-name'
          required
          maxLength={CONSULT_LIMITS.name}
          autoComplete='name'
          className='h-12 border-stone-400 bg-white dark:bg-white'
        />
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='consult-phone' className={FIELD_LABEL}>
          전화번호
        </label>
        <Input
          id='consult-phone'
          name='phone'
          type='tel'
          required
          autoComplete='tel'
          data-testid='consult-phone'
          aria-invalid={error === 'phone'}
          aria-describedby={error === 'phone' ? 'consult-error consult-phone-hint' : 'consult-phone-hint'}
          placeholder='예: 010-1234-5678'
          className='h-12 border-stone-400 bg-white dark:bg-white'
        />
        <p id='consult-phone-hint' className='text-sm leading-6 text-stone-600'>
          신청하면 이 번호로 연락드려요.
        </p>
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='consult-lesson' className={FIELD_LABEL}>
          관심 있는 수업 <span className={OPTIONAL}>(선택)</span>
        </label>
        {/* 브라우저 기본 화살표는 오른쪽 끝에 붙고 여백을 줄 수 없어, 숨기고 직접 그린다 */}
        <div className='relative'>
          <select
            id='consult-lesson'
            name='lesson'
            data-testid='consult-lesson'
            value={choice}
            onChange={(event) => setChoice(event.target.value)}
            className='h-12 w-full appearance-none rounded-md border border-stone-400 bg-white pr-10 pl-3 text-base text-stone-900 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
          >
            <option value=''>아직 정하지 않았어요</option>
            {LESSON_CHOICES.map((lesson) => (
              <option key={lesson} value={lesson}>
                {lesson}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className='pointer-events-none absolute top-1/2 right-3 size-5 -translate-y-1/2 text-stone-600'
          />
        </div>
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='consult-rank' className={FIELD_LABEL}>
          지금 기력 <span className={OPTIONAL}>(선택)</span>
        </label>
        <Input
          id='consult-rank'
          name='rank'
          maxLength={CONSULT_LIMITS.rank}
          placeholder='예: 타이젬 3단, 한게임 5급'
          className='h-12 border-stone-400 bg-white dark:bg-white'
        />
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='consult-time' className={FIELD_LABEL}>
          수업 가능한 시간 <span className={OPTIONAL}>(선택)</span>
        </label>
        <Input
          id='consult-time'
          name='availableTime'
          maxLength={CONSULT_LIMITS.availableTime}
          placeholder='예: 평일 저녁 8시 이후, 주말 오전'
          className='h-12 border-stone-400 bg-white dark:bg-white'
        />
      </div>

      <div className='flex flex-col gap-2'>
        <label htmlFor='consult-wish' className={FIELD_LABEL}>
          배우고 싶은 것 <span className={OPTIONAL}>(선택)</span>
        </label>
        <textarea
          id='consult-wish'
          name='wish'
          data-testid='consult-wish'
          maxLength={CONSULT_LIMITS.wish}
          rows={4}
          placeholder='예: 중반 전투에서 자꾸 무너져요'
          className='rounded-md border border-stone-400 bg-white px-3 py-3 text-base text-stone-900 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
        />
      </div>

      <div className='flex flex-col gap-2'>
        <label className='flex cursor-pointer items-start gap-3 leading-6'>
          <input
            type='checkbox'
            required
            data-testid='consult-agree'
            aria-describedby='consult-privacy'
            className='mt-0.5 size-5 shrink-0 cursor-pointer accent-emerald-800'
          />
          만 14세 이상이고, 상담을 위한 개인정보 수집에 동의해요
        </label>
        <p id='consult-privacy' className='pl-8 text-sm leading-6 text-stone-600'>
          이름과 전화번호, 양식에 적은 내용을 상담하는 데 쓰고 6개월 동안 보관해요. 동의하지 않으면 신청할 수 없어요.{' '}
          <Link href='/privacy' target='_blank' className='underline underline-offset-4'>
            개인정보 처리방침
          </Link>
        </p>
      </div>

      {error && (
        <p id='consult-error' role='alert' className='text-sm leading-6 text-red-700'>
          {ERROR_MESSAGE[error]}
        </p>
      )}

      <Button
        type='submit'
        size='lg'
        data-testid='consult-submit'
        disabled={isPending}
        className='h-12 text-base font-bold'
      >
        무료 상담 신청하기
      </Button>
    </form>
  );
}
