import { createContext, use } from 'react';
import type { DataLayer } from './ports/index.ts';

export const DataLayerContext = createContext<DataLayer | null>(null);

export function useDataLayer(): DataLayer {
  const layer = use(DataLayerContext);
  if (!layer) throw new Error('useDataLayer must be used inside DataLayerProvider');
  return layer;
}
