'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

import { useLessonChoice } from '@/app/_components/home/LessonChoiceProvider';
import { LESSON_CHOICES } from '@/app/_components/home/lessonPlans';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';

const FIELD_LABEL = 'text-sm font-bold text-stone-900';
const OPTIONAL = 'font-normal text-stone-600';

/**
 * 과외 상담 신청 양식.
 *
 * TODO: 신청을 어디로 보낼지(DB 저장 · 알림) 정해지지 않았다. 정해지면 서버 액션으로 바꾼다.
 * 그때까지는 받은 척하지 않고, 아직 받지 못한다고 그대로 알린다.
 */
export function ConsultForm() {
  const [submitted, setSubmitted] = useState(false);
  const { choice, setChoice } = useLessonChoice();

  return (
    <form
      className='flex flex-col gap-5 rounded-2xl border border-stone-200 bg-white p-6 sm:p-9'
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
      }}
    >
      <h3 className='font-serif-kr text-2xl font-bold text-stone-900'>무료 상담 신청</h3>

      <div className='flex flex-col gap-2'>
        <label htmlFor='consult-name' className={FIELD_LABEL}>
          이름
        </label>
        <Input
          id='consult-name'
          name='name'
          required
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
          aria-describedby='consult-phone-hint'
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
          rows={4}
          placeholder='예: 중반 전투에서 자꾸 무너져요'
          className='rounded-md border border-stone-400 bg-white px-3 py-3 text-base text-stone-900 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'
        />
      </div>

      <Button type='submit' size='lg' className='h-12 text-base font-bold'>
        무료 상담 신청하기
      </Button>

      {submitted && (
        <p role='status' className='text-sm leading-6 text-stone-700'>
          아직 신청을 받을 준비를 하고 있어요. 조금만 기다려 주세요.
        </p>
      )}
    </form>
  );
}
