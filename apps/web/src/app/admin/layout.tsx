import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { hasRole } from '@/features/auth/api/roles';

export const metadata: Metadata = { title: '관리 | 다음 한 수', robots: { index: false } };

/** 관리자만 들어온다. 다른 사람에게는 화면이 있다는 것도 알리지 않는다. 데이터는 DB 가 따로 막는다 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  if (!(await hasRole('admin'))) notFound();

  return (
    <div data-theme='light' className='min-h-screen bg-stone-50 font-sans-kr break-keep text-stone-900'>
      {children}
    </div>
  );
}
