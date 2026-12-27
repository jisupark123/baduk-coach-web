/** 홈에서 읽었는지 세는 구역. 홈의 요소 id 와 같다 */
export type HomeSection = 'lesson' | 'report' | 'teachers' | 'lesson-price' | 'report-price' | 'apply' | 'faq';

/** 같은 페이지의 구역으로 가는 링크가 놓인 자리 */
export type SectionLinkPlace = 'header' | 'hero' | 'comparison' | 'report_intro' | 'footer';

/** 상품 하나. 금액은 바뀔 수 있어 고른 묶음의 횟수로 구분한다 */
export type PlanProps = { plan_id: string; lessons: number; reports: number };

/** 홈(과외 소개) */
export type HomeEventProps = {
  /** 구역이 화면 가운데에 1초 넘게 머물렀다. 화면을 한 번 열 때 구역마다 한 번만 센다 */
  home_section_viewed: { section: HomeSection };
  /** 구역으로 가는 링크를 눌렀다. 수업료 카드의 버튼은 `plan_apply_clicked` 로 따로 센다 */
  section_link_clicked: { place: SectionLinkPlace; target: string };
  /** 실제 복기실 영상을 열었다 */
  review_room_opened: { place: 'comparison' | 'lesson_steps' };
  /** 리포트 견본을 골랐다. 견본 전체를 연 것은 `report_opened` 다 */
  report_sample_selected: { report_id: string };
  /** 수업료 카드에서 묶음을 바꿨다 */
  plan_option_selected: PlanProps;
  /** 레슨 카드의 상담 신청 버튼을 눌러 양식으로 갔다 */
  plan_apply_clicked: PlanProps;
  /** 자주 묻는 질문을 펼쳤다 */
  faq_opened: { faq_id: string };
};
