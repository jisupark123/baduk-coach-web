'use client';

import { type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';

import { AnalyticsHost } from '@/features/analytics/components/AnalyticsHost';
import { Toaster } from '@/shared/components/ui/sonner';
import { queryClient } from '@/shared/lib/query-client';

// 모든 페이지에 실리는 코드다. 바둑 엔진(@dodagames/go)처럼 큰 것은 쓰는 화면에 둔다
export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster position='top-center' />
      <AnalyticsHost />
    </QueryClientProvider>
  );
}
