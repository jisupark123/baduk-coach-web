'use client';

import { ErrorScreen } from '@/shared/components/ErrorScreen';

export default function RoomError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorScreen
      error={error}
      reset={reset}
      title='복기실을 불러오지 못했습니다'
      description='네트워크 상태를 확인하고 다시 시도해 주세요.'
    />
  );
}
