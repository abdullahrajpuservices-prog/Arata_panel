import { useMemo } from 'react';
import { RouterProvider } from 'react-router';
import { DeveloperWatermark } from '@/components/ui/DeveloperWatermark.tsx';
import { AppProviders } from './providers.tsx';
import { createAppRouter } from './router.ts';

export function App() {
  const router = useMemo(() => createAppRouter(), []);

  return (
    <AppProviders>
      <RouterProvider router={router} />
      <DeveloperWatermark />
    </AppProviders>
  );
}
