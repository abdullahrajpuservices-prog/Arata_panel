import type { ReactNode } from 'react';
import { DataLayerContext } from './data-layer-context.ts';
import type { DataLayer } from './ports/index.ts';

export interface DataLayerProviderProps {
  layer: DataLayer;
  children: ReactNode;
}

export function DataLayerProvider({ layer, children }: DataLayerProviderProps) {
  return <DataLayerContext value={layer}>{children}</DataLayerContext>;
}
