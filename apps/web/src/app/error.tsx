'use client';

import { TrackOnMount } from '@/features/analytics/components/TrackOnMount';
import { ErrorScreen } from '@/shared/components/ErrorScreen';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <TrackOnMount event={{ kind: 'error_shown', props: { digest: error.digest ?? null } }} />
      <ErrorScreen
        error={error}
        reset={reset}
        theme='light'
        title='문제가 발생했어요'
        description='잠시 후 다시 시도해 주세요.'
      />
    </>
  );
}
