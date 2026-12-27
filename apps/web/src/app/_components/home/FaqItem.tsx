'use client';

import { ChevronDown } from 'lucide-react';

import { track } from '@/features/analytics/track';

type FaqItemProps = { id: string; question: string; answer: string };

/** 누르면 펼쳐지는 질문 하나 */
export function FaqItem({ id, question, answer }: FaqItemProps) {
  return (
    <details
      data-testid={`faq-${id}`}
      className='group border-b border-stone-200'
      onToggle={(event) => {
        if (event.currentTarget.open) track({ kind: 'faq_opened', props: { faq_id: id } });
      }}
    >
      <summary className='flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg leading-7 font-bold [&::-webkit-details-marker]:hidden'>
        {question}
        <ChevronDown aria-hidden className='size-5 shrink-0 text-stone-600 group-open:rotate-180' />
      </summary>
      <p className='pb-6 leading-7 text-stone-600'>{answer}</p>
    </details>
  );
}
