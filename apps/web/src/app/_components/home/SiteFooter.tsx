import { SectionLink } from '@/app/_components/home/SectionLink';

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
      { sectionId: 'policy', label: '일정 변경과 환불' },
      { sectionId: 'apply', label: '무료 상담 신청' },
    ],
  },
];

/** 홈의 푸터 */
export function SiteFooter() {
  return (
    <footer className='border-t border-stone-200 px-6 pt-14 pb-8 text-sm text-stone-600'>
      <div className='mx-auto w-full max-w-6xl'>
        <div className='flex flex-col justify-between gap-10 sm:flex-row'>
          <div>
            <SectionLink sectionId='top' className='font-serif-kr text-xl font-bold text-stone-900'>
              다음 한 수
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

        <p className='mt-12 border-t border-stone-200 pt-6'>© {new Date().getFullYear()} 다음 한 수</p>
      </div>
    </footer>
  );
}
