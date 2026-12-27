/** 트랙과 상품, 금액. 정한 이유는 docs/marketing/POSITIONING.md "제품"에 있다 */

import type { PlanProps } from '@/features/analytics/events/home.type';

export type PlanOption = {
  /** 카드 위쪽 선택 버튼에 적는 말 */
  label: string;
  /** 묶음에 들어 있는 수업 횟수. 기보 리포트 트랙에는 수업이 없다 */
  lessons: number;
  /** 수업 한 번의 길이(시간). 수업이 없으면 0 */
  hoursPerLesson: number;
  /** 묶음에 들어 있는 리포트 판수. 레슨 트랙에는 리포트가 없다 */
  reports: number;
  total: number;
};

export type Plan = {
  id: string;
  name: string;
  duration: string;
  body: string;
  recommendedFor: string;
  points: readonly string[];
  /** 하나뿐이면 선택 버튼 없이 이름만 보여 준다 */
  options: readonly [PlanOption, ...PlanOption[]];
  isRecommended: boolean;
};

export const LESSON_PLANS: readonly Plan[] = [
  {
    id: 'lesson-trial',
    name: '레슨 체험하기',
    duration: '1시간',
    body: '내가 둔 판을 사범님과 복기해 봐요.',
    recommendedFor: '수업이 나와 맞는지 먼저 보고 싶은 분',
    points: ['사범님과 1:1 수업', '내 기보로 복기'],
    options: [{ label: '1회 체험', lessons: 1, hoursPerLesson: 1, reports: 0, total: 20_000 }],
    isRecommended: true,
  },
  {
    id: 'review',
    name: '복기 레슨',
    duration: '한 번에 1시간',
    body: '내가 둔 판을 가져와 복기해요.',
    recommendedFor: '평소에 많이 두는 분',
    points: ['사범님과 1:1 수업', '내 기보로 복기'],
    options: [
      { label: '주 1회', lessons: 4, hoursPerLesson: 1, reports: 0, total: 130_000 },
      { label: '주 2회', lessons: 8, hoursPerLesson: 1, reports: 0, total: 240_000 },
    ],
    isRecommended: false,
  },
  {
    id: 'game-review',
    name: '대국 + 복기 레슨',
    duration: '한 번에 2시간',
    body: '사범님과 한 판 두고, 그 판을 바로 복기해요.',
    recommendedFor: '사범님과 직접 두며 배우고 싶은 분',
    points: ['사범님과 1:1 수업', '약 1시간 대국, 남은 시간 복기'],
    options: [
      { label: '주 1회', lessons: 4, hoursPerLesson: 2, reports: 0, total: 250_000 },
      { label: '주 2회', lessons: 8, hoursPerLesson: 2, reports: 0, total: 480_000 },
    ],
    isRecommended: false,
  },
];

export const REPORT_PLANS: readonly Plan[] = [
  {
    id: 'report-trial',
    name: '기보 리포트 체험하기',
    duration: '1판',
    body: '한 판을 보내고 리포트를 받아 봐요.',
    recommendedFor: '어떤 리포트인지 먼저 보고 싶은 분',
    points: ['사범님이 직접 작성', '레슨 없이도 신청 가능'],
    options: [{ label: '1판 체험', lessons: 0, hoursPerLesson: 0, reports: 1, total: 15_000 }],
    isRecommended: true,
  },
  {
    id: 'report',
    name: '기보 리포트',
    duration: '여러 판 묶음',
    body: '궁금한 판이 생길 때마다 보내요.',
    recommendedFor: '내가 둔 판을 해설로 차근차근 짚어 보고 싶은 분',
    points: ['사범님이 직접 작성', '레슨 없이도 신청 가능'],
    options: [
      { label: '4판', lessons: 0, hoursPerLesson: 0, reports: 4, total: 90_000 },
      { label: '8판', lessons: 0, hoursPerLesson: 0, reports: 8, total: 160_000 },
    ],
    isRecommended: false,
  },
];

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

function describeUnit({ lessons, hoursPerLesson, reports, total }: PlanOption) {
  // 하나뿐인 체험은 총액이 곧 단가라, 금액 대신 정규 상품보다 싼 이유를 적는다
  if (lessons + reports === 1) return lessons === 1 ? '첫 1회 체험가' : '첫 1판 체험가';
  if (lessons === 0) return `판당 ${won(total / reports)}`;

  // 1시간이 넘는 수업은 회당 금액만 보면 비싸 보여 시간을 함께 적는다
  return `회당 ${won(total / lessons)}${hoursPerLesson > 1 ? ` (${hoursPerLesson}시간)` : ''}`;
}

/** 카드에 보여 주는 금액 문구 — 묶음의 내용, 총액, 하나씩 따진 금액 */
export function describePrice(option: PlanOption) {
  const { lessons, reports, total } = option;

  return {
    includes: lessons === 0 ? `리포트 ${reports}판` : `수업 ${lessons}회`,
    total: won(total),
    unit: describeUnit(option),
  };
}

/** 신청 양식에서 고르는 값 */
export const planChoice = (plan: Plan, option: PlanOption) =>
  plan.options.length === 1 ? plan.name : `${plan.name} · ${option.label}`;

/** 방문 기록에서 상품을 가리키는 값 */
export const planEventProps = ({ id }: Plan, { lessons, reports }: PlanOption): PlanProps => ({
  plan_id: id,
  lessons,
  reports,
});

/** 상담 신청 양식의 선택지. 기보 리포트는 상담을 거치지 않아 넣지 않는다 */
export const LESSON_CHOICES = LESSON_PLANS.flatMap((plan) => plan.options.map((option) => planChoice(plan, option)));
