/** 기보 파일의 글자를 읽는다. 국내 대국 사이트의 기보는 EUC-KR 인 것이 있다 */
export async function readSgfFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('euc-kr').decode(bytes);
  }
}
