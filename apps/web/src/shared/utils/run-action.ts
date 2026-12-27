import { toast } from 'sonner';

/**
 * DB 에 쓰는 함수를 돌리고, 실패(결과 not ok · 예외)하면 토스트로 알린다. 성공했으면 `true` 를 돌려준다.
 */
export async function runAction(action: () => Promise<{ ok: boolean }>, failMessage: string): Promise<boolean> {
  try {
    const result = await action();

    if (result.ok) return true;
  } catch {
    // 아래에서 같은 안내로 알린다
  }

  toast.error(failMessage);

  return false;
}
