/** SGF 원문 상한 (1MB). DB 의 octet_length CHECK 와 맞춘다. */
export const MAX_SGF_BYTES = 1_048_576;

/** 원문이 상한을 넘는가. DB 가 octet_length 로 재므로 글자 수가 아니라 UTF-8 바이트 수로 판정한다. */
export function exceedsMaxSgfBytes(content: string): boolean {
  return new TextEncoder().encode(content).length > MAX_SGF_BYTES;
}

export type SgfValidationError = 'extension' | 'too_large' | 'empty' | 'malformed';

export const SGF_ERROR_MESSAGE: Record<SgfValidationError, string> = {
  extension: '.sgf 파일만 올릴 수 있습니다.',
  too_large: '파일이 너무 큽니다. 1MB 이하만 올릴 수 있습니다.',
  empty: '빈 파일입니다.',
  malformed: 'SGF 형식이 아닌 것 같습니다. 파일을 확인해 주세요.',
};

/**
 * 업로드 전 최소 검증.
 * 정식 파싱은 M6 에서 @sabaki/sgf 로 한다 — 여기서는 명백히 잘못된 파일을
 * 서버까지 보내지 않고 즉시 돌려보내는 것이 목적이다.
 */
export function validateSgf(fileName: string, content: string): SgfValidationError | null {
  if (!fileName.toLowerCase().endsWith('.sgf')) return 'extension';

  const trimmed = content.trim();

  if (trimmed.length === 0) return 'empty';
  if (exceedsMaxSgfBytes(content)) return 'too_large';

  // SGF 는 게임 트리가 '('로 열리고 ')'로 닫힌다. 루트 속성 하나쯤은 있어야 한다.
  if (!trimmed.startsWith('(') || !trimmed.endsWith(')')) return 'malformed';
  if (!/;\s*[A-Z]{1,2}\[/.test(trimmed)) return 'malformed';

  return null;
}
