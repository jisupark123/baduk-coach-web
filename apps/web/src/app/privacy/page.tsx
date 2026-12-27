import type { Metadata } from 'next';

import { PolicyCard, PolicyPage, PolicyRow, PolicySection } from '@/app/_components/PolicyPage';

const OPERATOR = {
  contact: 'a00366@naver.com',
  effectiveDate: '2026년 12월 27일',
};

export const metadata: Metadata = {
  title: '개인정보 처리방침 | 다음 한 수',
  description: '다음 한 수가 어떤 개인정보를 왜 모으고 언제 지우는지 알려 드려요.',
  alternates: { canonical: '/privacy' },
};

type CollectedItem = {
  title: string;
  items: string;
  /** 적지 않아도 되는 항목 */
  optionalItems?: string;
  purpose: string;
  retention: string;
};

// 실제로 다루는 정보만 적는다. 새로 모으는 정보가 생기거나 보관 기간이 바뀌면 여기도 함께 고친다
const COLLECTED_ITEMS: readonly CollectedItem[] = [
  {
    title: '무료 상담을 신청할 때',
    items: '이름, 전화번호',
    optionalItems: '관심 있는 수업, 지금 기력, 수업 가능한 시간, 배우고 싶은 것',
    purpose: '전화로 상담하고 맞는 수업을 안내하는 데 써요.',
    retention: '신청한 날부터 6개월',
  },
  {
    title: '수업을 받을 때',
    items: '이름, 전화번호, 상담 내용, 수업 일정과 진행 기록, 입금·환불 기록',
    purpose: '수업을 진행하고, 일정을 연락하고, 수업료를 받거나 돌려드리는 데 써요.',
    retention: '수업이 끝날 때까지. 전자상거래법에 따라 계약·결제 기록은 5년, 불만·분쟁 처리 기록은 3년 보관해요.',
  },
  {
    title: '수업 변경·취소·환불을 요청할 때',
    items: '이름, 전화번호, 요청 종류, 어떤 수업인지, 요청한 시각',
    optionalItems: '희망 일시나 사유',
    purpose: '요청한 분이 맞는지 확인하고, 일정을 바꾸거나 수업료를 돌려드리는 데 써요.',
    retention: '취소·환불 요청은 전자상거래법에 따라 5년, 일정 변경 요청은 수업이 끝날 때까지 보관해요.',
  },
  {
    title: '구글로 로그인할 때',
    items: '이메일, 이름, 프로필 사진, 구글 계정 식별값',
    purpose: '로그인하고, 복기실에서 참가자를 구분하는 데 써요. 구글에서 받아요.',
    retention: '지워 달라고 요청할 때까지',
  },
  {
    title: '기보 리포트 출시 알림을 신청할 때',
    items: '전화번호, 고른 상품, 올린 기보(대국자 이름이 적혀 있으면 함께), 동의한 시각',
    purpose:
      '기보 리포트가 출시되면 문자로 알려 드리고, 어떤 기보로 신청했는지 확인하는 데만 써요. 동의한 분의 것만 받아요.',
    retention: '안내를 보내면 바로 지우고, 늦어도 동의한 날부터 6개월 안에 지워요.',
  },
  // 남기는 항목은 features/analytics 가 정한다
  {
    title: '사이트를 둘러볼 때',
    items:
      '본 화면과 머문 시간, 누른 버튼, 신청이 끝났는지, 들어온 사이트의 도메인과 홍보 링크의 표시, 기기 종류(휴대폰·컴퓨터), 방문마다 새로 만드는 임의의 번호',
    purpose:
      '어떤 내용이 도움이 되는지 보고 사이트를 고치는 데 써요. 이름, 전화번호, 로그인한 계정, 양식에 적은 내용은 이 기록에 남기지 않아요.',
    retention: '기록한 날부터 1년',
  },
];

const LINK = 'underline underline-offset-4';
const LIST = 'flex list-disc flex-col gap-1 pl-5';

const contactLink = (
  <a href={`mailto:${OPERATOR.contact}`} className={LINK}>
    {OPERATOR.contact}
  </a>
);

export default function PrivacyPage() {
  return (
    <PolicyPage title='개인정보 처리방침' description={`시행일: ${OPERATOR.effectiveDate}`}>
      <PolicySection title='1. 모으는 정보와 쓰는 곳, 보관 기간'>
        <p>만 14세 이상만 이용할 수 있어요. 만 14세 미만의 정보를 받은 것을 알게 되면 바로 지워요.</p>
        <ul className='flex flex-col gap-4'>
          {COLLECTED_ITEMS.map(({ title, items, optionalItems, purpose, retention }) => (
            <li key={title}>
              <PolicyCard title={title}>
                <PolicyRow label='모으는 정보'>
                  {items}
                  {optionalItems && <span className='block text-stone-600'>선택: {optionalItems}</span>}
                </PolicyRow>
                <PolicyRow label='쓰는 곳'>{purpose}</PolicyRow>
                <PolicyRow label='보관 기간'>{retention}</PolicyRow>
              </PolicyCard>
            </li>
          ))}
        </ul>
      </PolicySection>

      <PolicySection title='2. 지우는 방법'>
        <p>
          보관 기간이 끝나거나 더 필요하지 않으면 바로 지워요. 파일과 데이터베이스의 정보는 되살릴 수 없게 지우고,
          종이에 적은 정보는 잘게 자르거나 태워요.
        </p>
      </PolicySection>

      <PolicySection title='3. 쿠키와 방문 기록'>
        <p>
          로그인 상태를 유지하는 데 쿠키를 써요. 브라우저의 개인정보 보호 설정에서 쿠키를 막거나 지울 수 있지만, 막으면
          로그인하거나 복기실에 들어올 수 없어요. 광고용 쿠키는 쓰지 않아요.
        </p>
        <p>
          사이트를 둘러본 기록을 한 방문으로 묶으려고 임의의 번호를 브라우저 탭에 잠시 저장해요. 탭을 닫으면 사라져서,
          다음에 다시 와도 같은 분인지 알 수 없어요. 브라우저에서 자바스크립트를 끄면 기록이 남지 않지만, 로그인과
          신청도 할 수 없어요.
        </p>
      </PolicySection>

      <PolicySection title='4. 요청할 수 있는 것'>
        <p>
          내 정보를 보거나, 고치거나, 지우거나, 처리를 멈춰 달라고 언제든 요청할 수 있어요. 동의를 거둘 수도 있어요.{' '}
          {contactLink}으로 보내 주시면 본인인지 확인한 뒤 10일 안에 처리 결과를 알려 드려요.
        </p>
        <p>
          법정대리인이나 위임을 받은 분도 요청할 수 있고, 이때는 위임장을 확인해요. 법에 따라 보관해야 하는 정보는 그
          기간이 끝날 때까지 지울 수 없어요.
        </p>
      </PolicySection>

      <PolicySection title='5. 안전하게 지키는 방법'>
        <ul className={LIST}>
          <li>사이트와 주고받는 정보는 암호화해서 보내요.</li>
          <li>상담 신청과 수업 요청 내용은 권한을 받은 관리자만 볼 수 있어요.</li>
          <li>구글로 로그인하므로 비밀번호를 받거나 저장하지 않아요.</li>
        </ul>
      </PolicySection>

      <PolicySection title='6. 문의처'>
        <dl className='rounded-2xl border border-stone-200 bg-white p-5 sm:p-7'>
          <dt className='text-sm leading-7 font-bold text-stone-600'>개인정보 보호 담당</dt>
          <dd className='text-lg font-bold break-all text-stone-900'>{contactLink}</dd>
        </dl>
      </PolicySection>
    </PolicyPage>
  );
}
