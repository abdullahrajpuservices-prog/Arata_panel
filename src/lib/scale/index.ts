import { STAT_ABSOLUTE_MAX_AXES, STAT_MIN_AXES } from '@shared/contracts.ts';

export interface ScalePreset {
  id: '0-10' | '0-100';
  label: string;
  min: number;
  max: number;
}

export const SCALE_PRESETS: readonly ScalePreset[] = [
  { id: '0-10', label: '0 - 10', min: 0, max: 10 },
  { id: '0-100', label: '0 - 100', min: 0, max: 100 },
];

export type PreviewGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export function clampValue(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  const bounded = Math.min(max, Math.max(min, value));
  return Math.round(bounded * 100) / 100;
}

export function normalizeValue(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return (clampValue(value, min, max) - min) / (max - min);
}

export function stepForScale(min: number, max: number): number {
  return max - min <= 20 ? 0.5 : 1;
}

export function validateScaleRange(
  min: number,
  max: number,
): { ok: true; min: number; max: number } | { ok: false; message: string } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { ok: false, message: 'Scale bounds must be valid numbers' };
  }
  if (max <= min) {
    return { ok: false, message: 'Scale maximum must be greater than minimum' };
  }
  if (max - min < 1) {
    return { ok: false, message: 'Scale span must be at least 1' };
  }
  if (min < -1000 || max > 10_000) {
    return { ok: false, message: 'Scale bounds must stay between -1000 and 10000' };
  }
  return { ok: true, min, max };
}

export function canAddAxis(currentCount: number, configuredMax: number): boolean {
  const effectiveMax = Math.max(STAT_MIN_AXES, Math.min(configuredMax, STAT_ABSOLUTE_MAX_AXES));
  return currentCount < effectiveMax;
}

export function canRemoveAxis(currentCount: number): boolean {
  return currentCount > STAT_MIN_AXES;
}

export function findTopStatIds(
  values: Readonly<Record<string, number>>,
  statIds: readonly string[],
  min: number,
): Set<string> {
  if (statIds.length === 0) return new Set();
  let highest = -Infinity;
  for (const id of statIds) {
    const val = values[id] ?? min;
    if (val > highest) highest = val;
  }
  if (highest <= min) return new Set();
  const top = new Set<string>();
  for (const id of statIds) {
    if ((values[id] ?? min) === highest) top.add(id);
  }
  return top;
}

export function computeCompositeScore(
  values: Readonly<Record<string, number>>,
  statIds: readonly string[],
  min: number,
  max: number,
): number {
  if (statIds.length === 0) return 0;
  let total = 0;
  for (const id of statIds) {
    total += normalizeValue(values[id] ?? min, min, max);
  }
  return Math.round((total / statIds.length) * 1000) / 10;
}

export function previewGradeLetter(score: number): PreviewGrade {
  if (score >= 90) return 'S';
  if (score >= 75) return 'A';
  if (score >= 60) return 'B';
  if (score >= 40) return 'C';
  return 'D';
}
