/** 관리 화면에 적는 시각. 한국 시각으로 보여 준다 */
export const formatTime = (value: string) =>
  new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(
    new Date(value),
  );
