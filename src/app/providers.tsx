import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { domAnimation, LazyMotion, MotionConfig } from 'motion/react';
import { ToastViewport } from '@/components/ui/Toast.tsx';
import { DataLayerProvider } from '@/data/DataLayerProvider.tsx';
import { createLazyDataLayer } from '@/data/data-layer.ts';
import type { DataLayer } from '@/data/ports/index.ts';

export interface AppProvidersProps {
  dataLayer?: DataLayer;
  children: ReactNode;
}

export function AppProviders({ dataLayer, children }: AppProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  const [resolvedLayer] = useState(() => dataLayer ?? createLazyDataLayer());

  return (
    <QueryClientProvider client={queryClient}>
      <DataLayerProvider layer={resolvedLayer}>
        <LazyMotion features={domAnimation}>
          <MotionConfig reducedMotion="user">
            {children}
            <ToastViewport />
          </MotionConfig>
        </LazyMotion>
      </DataLayerProvider>
    </QueryClientProvider>
  );
}
