import type { ReactNode } from 'react';
import Link from 'next/link';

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
          <Link href='/' className='font-serif-kr text-2xl font-bold'>
            다음 한 수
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
