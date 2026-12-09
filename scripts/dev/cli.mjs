/**
 * 개발 스크립트 공용 CLI 헬퍼 — 오류 출력 후 종료.
 */

/** `[이름] 메시지`를 stderr 로 내고 종료 코드 1 로 끝내는 함수를 만든다. 예: `const fail = createFail('[dev]');` */
export function createFail(prefix) {
  return (message) => {
    console.error(`${prefix} ${message}`);
    process.exit(1);
  };
}
