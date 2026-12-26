import type { ReactNode } from 'react';

/** 겹쳐 놓은 종이 모양의 리포트 한 장 */
export function ReportPaper({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className='relative isolate min-w-0'>
      <div
        aria-hidden
        className='absolute inset-0 -z-10 translate-3.5 rounded-sm border border-stone-300 bg-stone-50 shadow-2xl shadow-stone-900/20'
      />
      <div aria-hidden className='absolute inset-0 -z-10 translate-2 rounded-sm border border-stone-300 bg-stone-50' />
      <div className='rounded-sm bg-white p-5 shadow-sm sm:p-10'>
        <header className='flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-b-2 border-stone-900 pb-4'>
          <h3 className='min-w-0 font-serif-kr text-2xl leading-snug font-bold wrap-anywhere text-stone-900'>
            {title}
          </h3>
          <span className='text-sm text-stone-600'>다음 한 수 기보 리포트</span>
        </header>
        <div className='mt-7'>{children}</div>
      </div>
    </article>
  );
}
