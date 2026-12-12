'use client';

import { ErrorScreen } from '@/shared/components/ErrorScreen';

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <ErrorScreen error={error} reset={reset} title='문제가 발생했습니다' description='잠시 후 다시 시도해 주세요.' />
  );
}
