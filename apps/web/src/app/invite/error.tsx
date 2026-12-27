'use client';

import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import { ErrorScreen } from '@/shared/components/ErrorScreen';

export default function InviteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <TrackOnMount event={{ kind: 'error_shown', props: { digest: error.digest ?? null } }} />
      <ErrorScreen
        error={error}
        reset={reset}
        theme='dark'
        title='초대를 확인하지 못했어요'
        description='네트워크 상태를 확인하고 다시 시도해 주세요.'
      />
    </>
  );
}
