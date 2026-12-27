'use client';

import { type ReactNode } from 'react';
import { SoundProvider } from '@dodagames/go';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AnalyticsHost } from '@/features/analytics/components/AnalyticsHost';
import { Toaster } from '@/shared/components/ui/sonner';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <SoundProvider>{children}</SoundProvider>
      <Toaster position='top-center' />
      <AnalyticsHost />
    </QueryClientProvider>
  );
}
