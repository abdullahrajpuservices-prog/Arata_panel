import type { RefObject } from 'react';

export interface ChartAxis {
  id: string;
  name: string;
}

export interface ChartScale {
  min: number;
  max: number;
}

export interface ChartSeries {
  id: string;
  name: string;
  values: Readonly<Record<string, number>>;
  kind?: 'primary' | 'compare' | 'clan_avg' | undefined;
}

export interface StatsChartProps {
  stats: readonly ChartAxis[];
  values: Readonly<Record<string, number>>;
  scale: ChartScale;
  series: readonly ChartSeries[];
  playerName?: string | undefined;
  ringCount?: number | undefined;
  svgRef?: RefObject<SVGSVGElement | null> | undefined;
}

export interface SeriesVisualStyle {
  stroke: string;
  fill: string;
  patternId: string;
  dashArray: string | undefined;
  marker: 'diamond' | 'square' | 'circle';
  strokeWidth: number;
}

export const SVG_COLORS = {
  ink: '#0A0A0D',
  charcoal: '#1C1C22',
  slate: '#26262E',
  ash: '#C9C9CE',
  crimson: '#E3151A',
  crimsonText: '#FF4A4D',
  crimsonDeep: '#9E0F13',
  bone: '#F2EFE8',
  gold: '#FFC400',
} as const;

export const SERIES_STYLES: readonly SeriesVisualStyle[] = [
  {
    stroke: SVG_COLORS.crimson,
    fill: 'rgba(227, 21, 26, 0.28)',
    patternId: 'arata-pat-crimson',
    dashArray: undefined,
    marker: 'diamond',
    strokeWidth: 2.6,
  },
  {
    stroke: SVG_COLORS.bone,
    fill: 'rgba(242, 239, 232, 0.14)',
    patternId: 'arata-pat-bone-stripe',
    dashArray: '10 4',
    marker: 'square',
    strokeWidth: 2.2,
  },
  {
    stroke: SVG_COLORS.ash,
    fill: 'rgba(201, 201, 206, 0.10)',
    patternId: 'arata-pat-ash-dots',
    dashArray: '4 4',
    marker: 'circle',
    strokeWidth: 2.0,
  },
];

export function styleForSeries(index: number, kind?: ChartSeries['kind']): SeriesVisualStyle {
  if (kind === 'clan_avg') return SERIES_STYLES[2] as SeriesVisualStyle;
  return SERIES_STYLES[Math.min(index, SERIES_STYLES.length - 1)] as SeriesVisualStyle;
}

export function formatStatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
