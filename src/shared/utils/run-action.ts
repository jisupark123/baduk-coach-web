import { unstable_rethrow } from 'next/navigation';
import { toast } from 'sonner';

/**
 * 서버 액션을 돌리고, 실패(결과 not ok · 예외)하면 토스트로 알린다. 성공했으면 `true` 를 돌려준다.
 *
 * 서버 액션의 redirect 는 예외로 전달된다. 삼키면 이동하지 못하므로 Next 내부 예외는 그대로 다시 던진다.
 */
export async function runAction(action: () => Promise<{ ok: boolean }>, failMessage: string): Promise<boolean> {
  try {
    const result = await action();

    if (result.ok) return true;
  } catch (error) {
    unstable_rethrow(error);
  }

  toast.error(failMessage);

  return false;
}
