import type { ReactNode } from 'react';
import Link from 'next/link';

import { AdminNav } from '@/app/admin/_components/AdminNav';
import { Logo } from '@/shared/components/Logo';

/** 관리 메뉴가 보이는 화면. 리포트 편집처럼 화면을 넓게 쓰는 곳은 이 묶음 밖에 둔다 */
export default function AdminMenuLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <header className='border-b border-stone-200 bg-white px-6'>
        <div className='mx-auto flex max-w-4xl flex-wrap items-center gap-x-8'>
          <Link href='/' className='py-4'>
            <Logo className='text-xl' />
          </Link>
          <AdminNav />
        </div>
      </header>
      <main className='px-6 py-10'>
        <div className='mx-auto flex max-w-4xl flex-col gap-8'>{children}</div>
      </main>
    </>
  );
}
