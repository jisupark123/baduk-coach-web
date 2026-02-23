'use client';

import { type ReactNode } from 'react';
import { SoundProvider } from '@dodagames/go';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { YorkieProvider } from '@yorkie-js/react';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

export function Providers({ children }: { children: ReactNode }) {
  return (
    <YorkieProvider apiKey={process.env.NEXT_PUBLIC_YORKIE_API_KEY!} rpcAddr='https://api.yorkie.dev'>
      <QueryClientProvider client={queryClient}>
        <SoundProvider>{children}</SoundProvider>
      </QueryClientProvider>
    </YorkieProvider>
  );
}
