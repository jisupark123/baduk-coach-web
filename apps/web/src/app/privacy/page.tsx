import type { Metadata } from 'next';

import { PolicyPage, PolicySection } from '@/app/_components/PolicyPage';

/**
 * 아직 정해지지 않은 운영 정보. 정해지면 채운다 — 비어 있는 동안에는 초안이라고 표시하고 검색에서 뺀다.
 * TODO: 운영자, 개인정보 보호책임자와 연락처, 시행일
 */
const OPERATOR = { name: '', officer: '', contact: '', effectiveDate: '' };
const IS_DRAFT = Object.values(OPERATOR).some((value) => value === '');

export const metadata: Metadata = {
  title: '개인정보 처리방침 | 다음 한 수',
  description: '다음 한 수가 어떤 개인정보를 왜 모으고 언제 지우는지 알려 드려요.',
  ...(IS_DRAFT && { robots: { index: false } }),
};

// 코드가 실제로 다루는 정보만 적는다. 새로 모으는 정보가 생기면 여기도 함께 고친다
const COLLECTED_ITEMS = [
  {
    title: '구글로 로그인할 때',
    items: '이메일, 이름, 프로필 사진, 구글 계정 식별값',
    purpose: '로그인하고, 복기실에서 참가자를 구분하는 데 써요.',
  },
  {
    title: '로그인 없이 복기실에 들어올 때',
    items: '임의로 만든 식별값, 자동으로 붙는 이름(예: 게스트 1)',
    purpose: '이름이나 연락처를 묻지 않고 참가자를 구분하는 데 써요.',
  },
  {
    title: '복기실을 쓸 때',
    items: '올린 기보와 그 안에 적힌 대국 정보, 놓은 수, 참가자와 접속 상태',
    purpose: '같은 판을 함께 보며 복기하는 데 써요.',
  },
  {
    title: '무료 상담을 신청할 때',
    items: '이름, 전화번호, 신청한 시각, 골라 적은 내용(관심 있는 수업, 기력, 수업 가능한 시간, 배우고 싶은 것)',
    purpose: '전화로 상담하고 맞는 사범님을 연결하는 데 써요. 동의한 분의 신청만 받아요.',
  },
  {
    title: '기보 리포트 출시 알림을 신청할 때',
    items: '전화번호, 고른 상품, 동의한 시각',
    purpose: '기보 리포트가 출시되면 문자로 알려 드리는 데만 써요. 동의한 분의 번호만 받아요.',
  },
  {
    title: '사이트에 접속할 때',
    items: 'IP 주소, 브라우저 정보, 접속 시각',
    purpose: '서비스를 안정적으로 운영하고 부정 이용을 막는 데 써요. 접속하면서 자동으로 만들어져요.',
  },
];

export default function PrivacyPage() {
  return (
    <PolicyPage title='개인정보 처리방침' description='어떤 정보를 왜 모으고 언제 지우는지 알려 드려요.'>
      {IS_DRAFT && (
        <p className='rounded-xl border border-stone-300 bg-white p-5 leading-7'>
          아직 준비 중인 초안이에요. 운영자와 문의처, 시행일을 정한 뒤 확정해요.
        </p>
      )}

      <PolicySection title='1. 모으는 정보와 쓰는 곳'>
        <dl className='flex flex-col gap-5'>
          {COLLECTED_ITEMS.map(({ title, items, purpose }) => (
            <div key={title}>
              <dt className='font-bold text-stone-900'>{title}</dt>
              <dd>{items}</dd>
              <dd className='text-stone-600'>{purpose}</dd>
            </div>
          ))}
        </dl>
      </PolicySection>

      <PolicySection title='2. 기보 리포트 신청'>
        <p>지금은 기보 리포트 신청을 받지 않아요. 신청 창에서 고른 기보는 보내거나 저장하지 않아요.</p>
        <p>
          기보 리포트 신청 창은 이용한 단계와 고른 상품만 기록해요. 이 기록은 이름, 계정, 전화번호와 연결하지 않아요.
        </p>
      </PolicySection>

      <PolicySection title='3. 보관하고 지우는 때'>
        <ul className='flex list-disc flex-col gap-1 pl-5'>
          <li>로그인 정보와 게스트 식별값은 지워 달라고 요청하면 지워요.</li>
          <li>상담 신청 내용은 신청한 날부터 6개월 동안 보관한 뒤 지워요.</li>
          <li>출시 알림을 받을 전화번호는 안내를 보내면 바로 지우고, 늦어도 동의한 날부터 6개월 안에 지워요.</li>
          <li>복기실과 그 안의 기보는 아무도 쓰지 않으면 보통 20분 안에 자동으로 지워요.</li>
          <li>법에서 보관하도록 정한 정보는 그 기간 동안 따로 보관해요.</li>
        </ul>
      </PolicySection>

      <PolicySection title='4. 맡기는 곳'>
        <p>개인정보를 팔지 않아요. 서비스를 운영하려고 아래 회사의 서비스를 이용해요.</p>
        <ul className='flex list-disc flex-col gap-1 pl-5'>
          <li>Supabase, Inc.: 로그인, 데이터 보관, 실시간 연결</li>
          <li>Vercel Inc.: 웹사이트 운영</li>
          <li>Slack Technologies, LLC: 새 상담 신청 알림(이름과 전화번호는 보내지 않아요)</li>
        </ul>
        <p>구글 로그인을 고르면 Google의 로그인 화면을 거쳐요.</p>
      </PolicySection>

      <PolicySection title='5. 쿠키'>
        <p>
          로그인 상태를 유지하는 데 쿠키를 써요. 브라우저 설정에서 막을 수 있지만, 막으면 로그인하거나 복기실에 들어올
          수 없어요. 광고용 쿠키는 쓰지 않아요.
        </p>
      </PolicySection>

      <PolicySection title='6. 요청할 수 있는 것'>
        <p>내 정보를 보거나, 고치거나, 지우거나, 처리를 멈춰 달라고 언제든 요청할 수 있어요.</p>
      </PolicySection>

      <PolicySection title='7. 문의처'>
        {IS_DRAFT ? (
          <p>준비 중이에요.</p>
        ) : (
          <ul className='flex flex-col gap-1'>
            <li>운영자: {OPERATOR.name}</li>
            <li>개인정보 보호책임자: {OPERATOR.officer}</li>
            <li>연락처: {OPERATOR.contact}</li>
            <li>시행일: {OPERATOR.effectiveDate}</li>
          </ul>
        )}
      </PolicySection>
    </PolicyPage>
  );
}
