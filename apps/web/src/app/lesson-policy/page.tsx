import type { Metadata } from 'next';

import { PolicyCard, PolicyPage, PolicyRow, PolicySection } from '@/app/_components/PolicyPage';
import { LessonRequestForm } from '@/app/lesson-policy/_components/LessonRequestForm';

const EFFECTIVE_DATE = '2026년 12월 27일';

export const metadata: Metadata = {
  title: '수업 변경·취소·환불 안내 | 다음 한 수',
  description: '다음 한 수의 수업 일정 변경, 결석, 취소, 환불 기준이에요.',
  alternates: { canonical: '/lesson-policy' },
};

// 정한 내용은 docs/marketing/POSITIONING.md "일정 변경, 결석, 환불"이 소유한다
export default function LessonPolicyPage() {
  return (
    <PolicyPage title='수업 변경·취소·환불 안내' description={`시행일: ${EFFECTIVE_DATE}`}>
      <PolicySection title='1. 예약과 결제'>
        <p>상담 신청은 결제가 아니에요. 상담에서 일정을 정하고, 결제가 확인되면 수업이 확정돼요.</p>
        <p>수업과 기보 리포트는 만 14세 이상만 신청할 수 있어요.</p>
      </PolicySection>

      <PolicySection title='2. 일정 변경과 결석'>
        <PolicyCard>
          <PolicyRow label='24시간 전까지'>자유롭게 바꿀 수 있어요.</PolicyRow>
          <PolicyRow label='24시간 이내, 결석'>수업 1회를 쓴 것으로 계산해요.</PolicyRow>
          <PolicyRow label='어쩔 수 없는 사정'>
            질병, 입원, 가족상 같은 사정이 있으면 횟수를 쓰지 않고 날짜를 다시 잡아요.
          </PolicyRow>
          <PolicyRow label='지각'>늦게 들어와도 예정된 시간에 끝나요.</PolicyRow>
        </PolicyCard>
      </PolicySection>

      <PolicySection title='3. 사범님이나 사이트 사정'>
        <PolicyCard>
          <PolicyRow label='수업 취소'>
            횟수를 쓰지 않아요. 다른 날로 옮기거나 그 수업만큼 환불받을 수 있어요.
          </PolicyRow>
          <PolicyRow label='사범님 지각'>늦은 만큼 더 하거나, 다른 날에 채워 드려요.</PolicyRow>
          <PolicyRow label='접속 장애'>사이트 문제로 수업을 하지 못하면 횟수를 쓰지 않고 날짜를 다시 잡아요.</PolicyRow>
        </PolicyCard>
      </PolicySection>

      <PolicySection title='4. 이용 기간'>
        <PolicyCard>
          <PolicyRow label='레슨 체험'>수업이 확정된 날부터 30일</PolicyRow>
          <PolicyRow label='수업 4회, 8회'>첫 수업일부터 8주</PolicyRow>
        </PolicyCard>
        <p>
          사범님 사정으로 미뤄진 기간은 더해 드려요. 기간이 지나도 남은 수업은 사라지지 않고, 아래 기준대로 환불해
          드려요.
        </p>
      </PolicySection>

      <PolicySection title='5. 환불'>
        <p>레슨과 기보 리포트에 똑같이 적용돼요. 위약금은 없어요.</p>
        <PolicyCard>
          <PolicyRow label='시작하기 전'>전액</PolicyRow>
          <PolicyRow label='시작한 뒤'>
            남은 수업이나 쓰지 않은 리포트만큼
            <span className='block text-stone-600'>실제로 낸 금액 ÷ 전체 횟수(판수) × 남은 횟수(판수)</span>
          </PolicyRow>
          <PolicyRow label='예시'>8회 24만 원 중 3회를 썼다면, 남은 5회만큼 15만 원을 돌려드려요.</PolicyRow>
          <PolicyRow label='돌려받는 방법'>결제한 수단으로 돌려드려요.</PolicyRow>
          <PolicyRow label='걸리는 시간'>
            요청한 날부터 3영업일 안에 처리해요. 카드사나 은행에 따라 실제로 확인되는 날은 더 늦을 수 있어요.
          </PolicyRow>
        </PolicyCard>
      </PolicySection>

      <PolicySection title='6. 변경·취소·환불 요청'>
        <p>아래 양식으로 보내 주세요. 요청을 보낸 시각을 기준으로 하고, 연락드려 확인한 뒤 처리해요.</p>
        <LessonRequestForm />
      </PolicySection>
    </PolicyPage>
  );
}
