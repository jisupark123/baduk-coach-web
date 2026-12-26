import type { Metadata } from 'next';

import { PolicyPage, PolicySection } from '@/app/_components/PolicyPage';

export const metadata: Metadata = {
  title: '수업 변경·취소·환불 안내 | 다음 한 수',
  description: '다음 한 수의 수업 일정 변경, 결석, 취소, 환불 기준이에요.',
};

// 정한 내용은 docs/marketing/POSITIONING.md "일정 변경, 결석, 환불"이 소유한다
const LESSON_POLICIES = [
  { title: '일정 변경', body: '수업 24시간 전까지는 자유롭게 바꿀 수 있어요.' },
  { title: '24시간 이내 변경과 결석', body: '수업 1회를 쓴 것으로 계산해요. 첫 한 번은 보강해 드려요.' },
  { title: '지각', body: '늦게 들어와도 예정된 시간에 끝나요.' },
  { title: '사범님 사정으로 취소', body: '보강과 환불 중에 고를 수 있어요.' },
  {
    title: '환불',
    body: '첫 수업 전에는 전액, 시작한 뒤에는 남은 수업이나 쓰지 않은 리포트만큼 돌려드려요. 수업 1회나 리포트 1판의 금액은 총액을 횟수나 판수로 나눠 계산해요. 위약금은 없고, 요청하면 3영업일 안에 돌려드려요.',
  },
  { title: '이용 기간', body: '수업 4회와 8회 모두 6주 안에 쓰면 돼요.' },
];

export default function LessonPolicyPage() {
  return (
    <PolicyPage
      title='수업 변경·취소·환불 안내'
      description='환불 기준은 레슨과 기보 리포트에, 나머지는 레슨에만 적용돼요.'
    >
      {LESSON_POLICIES.map(({ title, body }) => (
        <PolicySection key={title} title={title}>
          <p>{body}</p>
        </PolicySection>
      ))}
    </PolicyPage>
  );
}
