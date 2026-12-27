'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const MENU = [
  { href: '/admin/rooms', label: '복기방' },
  { href: '/admin/consults', label: '상담 신청' },
  { href: '/admin/lesson-requests', label: '수업 요청' },
  { href: '/admin/reports', label: '기보 리포트' },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label='관리 메뉴' className='flex gap-6'>
      {MENU.map(({ href, label }) => {
        const isCurrent = pathname === href;

        return (
          <Link
            key={href}
            href={href}
            aria-current={isCurrent ? 'page' : undefined}
            className={`border-b-2 py-4 font-medium ${isCurrent ? 'border-emerald-800 text-emerald-800' : 'border-transparent text-stone-600 hover:text-stone-900'}`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
