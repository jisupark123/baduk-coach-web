/** 기보 리포트 견본. `report_id` 는 누구나 볼 수 있는 견본의 ID 다 */
export type ReportEventProps = {
  report_opened: { report_id: string };
  /** 책갈피로 나뉜 부분을 처음 펼쳤다. 0은 하이라이트라 여는 순간 보이므로 세지 않고, 마지막 번호가 총평이다 */
  report_chapter_opened: { report_id: string; chapter: number; last_chapter: number };
};
