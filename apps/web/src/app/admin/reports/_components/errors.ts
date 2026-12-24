import { toast } from 'sonner';

type ActionResult = { ok: true } | { ok: false; error: 'invalid' | 'incomplete' | 'failed'; missing?: string[] };

/** 실패한 이유를 토스트로 알린다. 성공했으면 true */
export function reportResult(result: ActionResult): boolean {
  if (result.ok) return true;

  if (result.error === 'incomplete') {
    toast.error(`공개하려면 더 채워 주세요: ${result.missing?.join(', ')}`);
  } else if (result.error === 'invalid') {
    toast.error('저장할 수 없는 내용이 있어요. 제목과 글자 수를 확인해 주세요.');
  } else {
    toast.error('처리하지 못했어요. 잠시 뒤에 다시 해 주세요.');
  }

  return false;
}

/** 요청 자체가 실패한 경우(연결 끊김 등)도 같은 모양으로 바꾼다 */
export async function settle<T extends { ok: boolean }>(
  action: Promise<T>,
): Promise<T | { ok: false; error: 'failed' }> {
  try {
    return await action;
  } catch {
    return { ok: false, error: 'failed' };
  }
}
