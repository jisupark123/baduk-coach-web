/** 로그인. 초대 화면에도 같은 버튼이 있어 어디서 눌렀는지는 기록의 `path` 로 가른다 */
export type AuthEventProps = {
  login_attempted: { provider: 'google' };
  /**
   * 구글에 다녀온 결과. 구글 화면에서 취소해도 `failed` 다.
   * 돌아오지 않고 탭을 닫거나 뒤로 가면 오지 않는다 — 시도만 있고 결과가 없는 방문이 그 경우다.
   */
  login_result: { result: 'success' | 'failed' };
};
