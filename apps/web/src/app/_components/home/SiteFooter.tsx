import Link from 'next/link';

import { SectionLink } from '@/app/_components/home/SectionLink';
import { Logo } from '@/shared/components/Logo';

const FOOTER_MENUS = [
  {
    title: '수업',
    links: [
      { sectionId: 'lesson', label: '레슨 진행 방식' },
      { sectionId: 'report', label: '기보 리포트' },
      { sectionId: 'teachers', label: '사범님 소개' },
    ],
  },
  {
    title: '신청',
    links: [
      { sectionId: 'price', label: '수업료' },
      { sectionId: 'apply', label: '무료 상담 신청' },
      { sectionId: 'faq', label: '자주 묻는 질문' },
    ],
  },
];

const POLICY_LINKS = [
  { href: '/lesson-policy', label: '수업 변경·취소·환불 안내', className: '' },
  { href: '/privacy', label: '개인정보 처리방침', className: 'font-bold text-stone-900' },
];

/** 홈의 푸터 */
export function SiteFooter() {
  return (
    <footer className='border-t border-stone-200 px-6 pt-14 pb-8 text-sm text-stone-600'>
      <div className='mx-auto w-full max-w-6xl'>
        <div className='flex flex-col justify-between gap-10 sm:flex-row'>
          <div>
            <SectionLink sectionId='top' place='footer'>
              <Logo className='text-xl' />
            </SectionLink>
            <p className='mt-2 leading-6'>1:1 온라인 바둑 과외</p>
          </div>

          <nav aria-label='푸터 메뉴' className='grid grid-cols-2 gap-10 sm:gap-20'>
            {FOOTER_MENUS.map(({ title, links }) => (
              <div key={title}>
                <h2 className='font-bold text-stone-900'>{title}</h2>
                <ul className='mt-2 flex flex-col'>
                  {links.map(({ sectionId, label }) => (
                    <li key={sectionId}>
                      <SectionLink
                        sectionId={sectionId}
                        place='footer'
                        className='inline-block py-1.5 hover:text-stone-900 hover:underline'
                      >
                        {label}
                      </SectionLink>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className='mt-12 flex flex-col gap-4 border-t border-stone-200 pt-6 sm:flex-row-reverse sm:items-center sm:justify-between'>
          <ul className='flex flex-wrap gap-x-6'>
            {POLICY_LINKS.map(({ href, label, className }) => (
              <li key={href}>
                <Link href={href} className={`inline-block py-1.5 hover:text-stone-900 hover:underline ${className}`}>
                  {label}
                </Link>
              </li>
            ))}
          </ul>
          <p>© {new Date().getFullYear()} 다음 한 수</p>
        </div>
      </div>
    </footer>
  );
}
