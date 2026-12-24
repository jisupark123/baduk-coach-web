/** 트랙과 상품, 금액. 정한 이유는 docs/marketing/POSITIONING.md "제품"에 있다 */

/** 레슨에 들어 있는 기보 리포트 1판의 값(원). 수업 회당 금액과 환불 금액을 계산할 때 쓴다 */
const INCLUDED_REPORT_PRICE = 20_000;

export type PlanOption = {
  /** 카드 위쪽 선택 버튼에 적는 말 */
  label: string;
  /** 묶음에 들어 있는 수업 횟수. 기보 분석 트랙에는 수업이 없다 */
  lessons: number;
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
    points: ['사범님과 1:1 수업', '내 기보로 복기', '한 사람이 한 번만 신청'],
    options: [{ label: '1회 체험', lessons: 1, reports: 0, total: 20_000 }],
    isRecommended: false,
  },
  {
    id: 'review',
    name: '복기 레슨',
    duration: '한 번에 1시간',
    body: '내가 둔 판을 가져와 수업 내내 복기해요.',
    recommendedFor: '평소에 많이 두는 분',
    points: ['사범님과 1:1 수업', '내 기보로 복기', '기보 리포트 포함'],
    options: [
      { label: '주 1회', lessons: 4, reports: 1, total: 150_000 },
      { label: '주 2회', lessons: 8, reports: 2, total: 280_000 },
    ],
    isRecommended: true,
  },
  {
    id: 'game-review',
    name: '대국 + 복기 레슨',
    duration: '한 번에 2시간',
    body: '사범님과 한 판 두고, 그 판을 바로 복기해요.',
    recommendedFor: '사범님과 직접 두며 배우고 싶은 분',
    points: ['사범님과 1:1 수업', '약 1시간 대국, 남은 시간 복기', '기보 리포트 포함'],
    options: [
      { label: '주 1회', lessons: 4, reports: 1, total: 270_000 },
      { label: '주 2회', lessons: 8, reports: 2, total: 520_000 },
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
    points: ['사범님이 직접 작성', '한 사람이 한 번만 신청'],
    options: [{ label: '1판 체험', lessons: 0, reports: 1, total: 20_000 }],
    isRecommended: false,
  },
  {
    id: 'report',
    name: '기보 리포트',
    duration: '여러 판 묶음',
    body: '궁금한 판이 생길 때마다 보내요.',
    recommendedFor: '수업 시간을 따로 내기 어려운 분',
    points: ['사범님이 직접 작성', '약속 시간 없이 이용'],
    options: [
      { label: '4판', lessons: 0, reports: 4, total: 90_000 },
      { label: '8판', lessons: 0, reports: 8, total: 160_000 },
    ],
    isRecommended: false,
  },
];

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

/** 카드에 보여 주는 금액 문구 — 묶음의 내용, 총액, 하나씩 따진 금액 */
export function describePrice({ lessons, reports, total }: PlanOption) {
  if (lessons === 0) {
    return { includes: `리포트 ${reports}판`, total: won(total), unit: `판당 ${won(total / reports)}` };
  }
  const perLesson = won((total - reports * INCLUDED_REPORT_PRICE) / lessons);

  if (reports === 0) return { includes: `수업 ${lessons}회`, total: won(total), unit: `회당 ${perLesson}` };

  return {
    includes: `수업 ${lessons}회 + 리포트 ${reports}판`,
    total: won(total),
    unit: `수업 회당 ${perLesson} + 리포트 판당 ${won(INCLUDED_REPORT_PRICE)}`,
  };
}

/** 신청 양식에서 고르는 값 */
export const planChoice = (plan: Plan, option: PlanOption) =>
  plan.options.length === 1 ? plan.name : `${plan.name} · ${option.label}`;

const choicesOf = (plans: readonly Plan[]) =>
  plans.flatMap((plan) => plan.options.map((option) => planChoice(plan, option)));

export const PLAN_CHOICES = [
  { track: '레슨', choices: choicesOf(LESSON_PLANS) },
  { track: '기보 분석', choices: choicesOf(REPORT_PLANS) },
];
