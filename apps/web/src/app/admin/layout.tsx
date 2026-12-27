import type { ReactNode } from 'react';
import type { Metadata } from 'next';

import { AdminGate } from '@/app/admin/_components/AdminGate';

export const metadata: Metadata = { title: '관리 | 다음 한 수', robots: { index: false } };

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div data-theme='light' className='min-h-screen bg-stone-50 font-sans-kr break-keep text-stone-900'>
      <AdminGate>{children}</AdminGate>
    </div>
  );
}
