// 카카오톡 · 네이버 · 인스타그램 · 페이스북 · 라인
const IN_APP = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\//i;

/** 메신저나 앱 안에서 링크를 연 브라우저인가. 구글은 앱 안의 브라우저에서 로그인을 막을 수 있다 */
export const isInAppBrowser = (userAgent: string) => IN_APP.test(userAgent);
