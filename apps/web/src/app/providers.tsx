'use client';

import { type ReactNode } from 'react';
import { SoundProvider } from '@dodagames/go';
import { QueryClientProvider } from '@tanstack/react-query';

import { AnalyticsHost } from '@/features/analytics/components/AnalyticsHost';
import { Toaster } from '@/shared/components/ui/sonner';
import { queryClient } from '@/shared/lib/query-client';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SoundProvider>{children}</SoundProvider>
      <Toaster position='top-center' />
      <AnalyticsHost />
    </QueryClientProvider>
  );
}
