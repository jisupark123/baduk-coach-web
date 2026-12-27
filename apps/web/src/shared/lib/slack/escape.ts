/** Slack 이 링크나 전체 호출(<!channel>)로 읽는 글자를 막는다. 방문자가 적은 값은 모두 거친다 */
export const escapeSlack = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
