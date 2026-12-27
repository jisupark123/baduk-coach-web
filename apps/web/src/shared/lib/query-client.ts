import { type Query, QueryClient } from '@tanstack/react-query';

/** 앱에 하나만 둔다. DB 에 쓰는 함수(features/<기능>/api)가 끝나고 화면을 갱신할 때도 이것을 쓴다 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      // 탭으로 돌아올 때 다시 읽을지는 화면이 정한다 (복기방은 RoomChannelProvider)
      refetchOnWindowFocus: false,
    },
  },
});

/** 처음부터 읽지 못했을 때만 오류 화면(error.tsx)으로 보낸다. 보여 주던 내용이 있으면 그대로 둔다 */
export const throwWithoutData = (_error: Error, query: Pick<Query, 'state'>) => query.state.data === undefined;
