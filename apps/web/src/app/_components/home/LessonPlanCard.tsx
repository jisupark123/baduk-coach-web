'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';

import { useLessonChoice } from '@/app/_components/home/LessonChoiceProvider';
import { describePrice, type Plan, planChoice } from '@/app/_components/home/lessonPlans';
import { ReportApplyDialog } from '@/app/_components/home/ReportApplyDialog';
import { SectionLink } from '@/app/_components/home/SectionLink';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/** 상품 하나의 카드. 위쪽에서 묶음을 바꾸면 그 묶음의 금액을 보여 준다 */
export function LessonPlanCard({ plan }: { plan: Plan }) {
  const [selected, setSelected] = useState(plan.options[0]);
  const { setChoice } = useLessonChoice();
  const { id, name, duration, body, recommendedFor, points, options, isRecommended } = plan;
  const price = describePrice(selected);

  return (
    <li
      className={cn(
        'relative flex flex-col rounded-2xl border bg-white p-6 sm:p-7',
        isRecommended ? 'border-emerald-800 shadow-lg ring-1 shadow-stone-900/10 ring-emerald-800' : 'border-stone-200',
      )}
    >
      {isRecommended && (
        <span className='absolute -top-4 right-6 rounded-full bg-emerald-800 px-4 py-1 text-sm font-bold text-white'>
          추천
        </span>
      )}

      {options.length === 1 ? (
        // 고를 것이 없는 상품 — 다른 카드의 선택 버튼과 같은 자리에 이름만 보여 준다
        <p className='flex h-14 items-center justify-center rounded-xl bg-stone-100 font-bold text-stone-700'>
          {selected.label}
        </p>
      ) : (
        <fieldset className='flex h-14 gap-1 rounded-xl bg-stone-100 p-1'>
          <legend className='sr-only'>{name} 묶음</legend>
          {options.map((option) => (
            <label key={option.label} className='flex-1 cursor-pointer'>
              <input
                type='radio'
                name={`${id}-option`}
                value={option.label}
                checked={selected === option}
                onChange={() => setSelected(option)}
                className='peer sr-only'
              />
              <span className='flex h-12 items-center justify-center rounded-lg font-bold text-stone-600 peer-checked:bg-white peer-checked:text-emerald-800 peer-checked:shadow-sm peer-focus-visible:ring-3 peer-focus-visible:ring-ring'>
                {option.label}
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <p className='mt-6 text-sm font-bold text-stone-600'>{duration}</p>
      <h4 className='mt-1 font-serif-kr text-xl font-bold text-stone-900'>{name}</h4>
      <p className='mt-3 leading-7 text-stone-600'>{body}</p>

      <div className='mt-5 border-y border-stone-200 py-4'>
        <p className='text-sm font-bold text-emerald-800'>이런 분께 맞아요</p>
        <p className='mt-1 leading-7 font-bold text-stone-900'>{recommendedFor}</p>
      </div>

      <ul className='mt-5 mb-7 flex flex-col gap-3'>
        {points.map((point) => (
          <li key={point} className='flex gap-2 leading-7 text-stone-700'>
            <Check aria-hidden className='mt-1.5 size-4 shrink-0 text-emerald-800' />
            {point}
          </li>
        ))}
      </ul>

      <div className='mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-4'>
        <p aria-live='polite'>
          <span className='block text-sm text-stone-600'>{price.includes}</span>
          <span className='block text-3xl font-bold tracking-tight text-stone-900'>{price.total}</span>
        </p>
        {selected.lessons === 0 ? (
          <ReportApplyDialog plan={plan} option={selected} />
        ) : (
          <Button asChild size='lg' className='h-12 px-5 text-base font-bold'>
            <SectionLink sectionId='apply' onClick={() => setChoice(planChoice(plan, selected))}>
              <span className='sr-only'>{name} </span>
              상담 신청하기
            </SectionLink>
          </Button>
        )}
      </div>
      <p className='mt-3 text-sm text-stone-600'>{price.unit}</p>
    </li>
  );
}
