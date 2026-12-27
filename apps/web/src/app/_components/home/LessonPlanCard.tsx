'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';

import { useLessonChoice } from '@/app/_components/home/LessonChoiceProvider';
import { describePrice, type Plan, planChoice, planEventProps } from '@/app/_components/home/lessonPlans';
import { ReportApplyDialog } from '@/app/_components/home/ReportApplyDialog';
import { SectionLink } from '@/app/_components/home/SectionLink';
import { track } from '@/features/analytics/track';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/utils/css';

/** 상품 하나의 카드. 위쪽에서 묶음을 바꾸면 그 묶음의 금액을 보여 준다 */
export function LessonPlanCard({ plan }: { plan: Plan }) {
  // 서버가 페이지를 다시 그리면 plan 이 새 객체로 오므로, 객체 대신 라벨을 기억한다
  const [selectedLabel, setSelectedLabel] = useState(plan.options[0].label);
  const { setChoice } = useLessonChoice();
  const { id, name, duration, body, recommendedFor, points, options, isRecommended } = plan;
  const selected = options.find((option) => option.label === selectedLabel) ?? options[0];
  const price = describePrice(selected);
  // 묶음을 고르는 레슨은 횟수를 첫 줄에 적는다. 체험과 기보 리포트는 카드 위쪽에 이미 적혀 있다
  const includedItems =
    options.length > 1 && selected.lessons > 0
      ? [`${selected.label} · 총 ${selected.lessons}회 수업`, ...points]
      : points;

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
                onChange={() => {
                  setSelectedLabel(option.label);
                  track({ kind: 'plan_option_selected', props: planEventProps(plan, option) });
                }}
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
        {includedItems.map((point) => (
          <li key={point} className='flex gap-2 leading-7 text-stone-700'>
            <Check aria-hidden className='mt-1.5 size-4 shrink-0 text-emerald-800' />
            {point}
          </li>
        ))}
      </ul>

      <p aria-live='polite' className='mt-auto text-sm text-stone-600'>
        {price.includes} · {price.unit}
      </p>
      <div className='mt-1 flex flex-wrap items-end justify-between gap-x-3 gap-y-4'>
        <p aria-live='polite' className='text-3xl font-bold tracking-tight text-stone-900'>
          {price.total}
        </p>
        {selected.lessons === 0 ? (
          <ReportApplyDialog plan={plan} option={selected} />
        ) : (
          <Button asChild size='lg' className='h-12 px-5 text-base font-bold'>
            <SectionLink
              sectionId='apply'
              onClick={() => {
                setChoice(planChoice(plan, selected));
                track({ kind: 'plan_apply_clicked', props: planEventProps(plan, selected) });
              }}
            >
              <span className='sr-only'>{name} </span>
              상담 신청하기
            </SectionLink>
          </Button>
        )}
      </div>
    </li>
  );
}
