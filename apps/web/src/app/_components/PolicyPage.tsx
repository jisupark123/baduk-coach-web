import type { ReactNode } from 'react';
import Link from 'next/link';

import { Logo } from '@/shared/components/Logo';

type PolicyPageProps = {
  title: string;
  description: string;
  children: ReactNode;
};

/** 푸터에서 여는 안내 문서(수업 변경·환불, 개인정보)의 공통 틀 */
export function PolicyPage({ title, description, children }: PolicyPageProps) {
  return (
    <div data-theme='light' className='min-h-screen bg-stone-50 font-sans-kr break-keep text-stone-900'>
      <div className='mx-auto w-full max-w-3xl px-6 py-5'>
        <header>
          <Link href='/'>
            <Logo className='text-2xl' />
          </Link>
        </header>

        <main className='py-14 sm:py-20'>
          <h1 className='font-serif-kr text-3xl leading-snug font-bold sm:text-4xl'>{title}</h1>
          <p className='mt-4 text-lg leading-8 text-stone-600'>{description}</p>
          <div className='mt-12 flex flex-col gap-10'>{children}</div>
        </main>

        <footer className='border-t border-stone-200 py-6 text-sm'>
          <Link href='/' className='inline-block py-1.5 text-stone-600 hover:text-stone-900 hover:underline'>
            홈으로
          </Link>
        </footer>
      </div>
    </div>
  );
}

export function PolicySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className='text-xl font-bold'>{title}</h2>
      <div className='mt-3 flex flex-col gap-3 leading-7 text-stone-700'>{children}</div>
    </section>
  );
}

/** 이름표와 내용을 줄마다 보여 주는 카드. 제목과 줄 사이를 선으로 나눈다 */
export function PolicyCard({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className='rounded-2xl border border-stone-200 bg-white p-5 sm:p-7'>
      {title && <h3 className='mb-4 border-b border-stone-200 pb-4 text-lg font-bold text-stone-900'>{title}</h3>}
      <dl className='divide-y divide-stone-200'>{children}</dl>
    </div>
  );
}

/** 이름표와 내용 한 줄. 휴대폰에서는 위아래로 쌓는다 */
export function PolicyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className='py-4 first:pt-0 last:pb-0 sm:grid sm:grid-cols-4 sm:gap-4'>
      <dt className='text-sm leading-7 font-bold text-stone-600'>{label}</dt>
      <dd className='sm:col-span-3'>{children}</dd>
    </div>
  );
}
