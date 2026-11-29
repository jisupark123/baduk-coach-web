'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';

/**
 * 오프라인이 아닐 때만 `router.refresh()` 하는 함수.
 *
 * Next 는 refresh 의 RSC fetch 가 실패하면 브라우저 하드 내비게이션으로 폴백한다.
 * 오프라인에서 부르면 방 화면이 통째로 브라우저 오프라인 페이지로 바뀐다.
 */
export function useSafeRefresh() {
  const router = useRouter();

  return useCallback(() => {
    if (navigator.onLine) router.refresh();
  }, [router]);
}
