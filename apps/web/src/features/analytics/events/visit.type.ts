/** 방문과 화면 이동 */
export type VisitEventProps = {
  /** 탭을 열어 처음 들어왔다. 들어온 화면은 기록의 `path` 다 */
  visit_started: {
    /** 이전 사이트의 도메인. 주소 전체에는 검색어나 개인정보가 섞일 수 있어 도메인만 남긴다. 직접 들어왔으면 null */
    referrer_host: string | null;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
  };
  /** 화면을 열었다. 관리 화면(/admin)은 세지 않는다 */
  page_viewed: Record<string, never>;
  /**
   * 화면을 떠났다. `visible_ms` 는 탭이 앞에 보이던 시간만 잰다.
   * 휴대폰에서 브라우저를 통째로 닫으면 오지 않을 수 있다 — 없다고 해서 머물지 않은 것은 아니다.
   */
  page_left: { visible_ms: number };
  /** 오류 화면을 보았다. 신청이 줄었을 때 싫어서 안 한 것과 고장 나서 못 한 것을 가른다 */
  error_shown: { digest: string | null };
};
