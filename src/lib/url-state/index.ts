import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import { z } from 'zod';
import {
  STAT_ABSOLUTE_MAX_AXES,
  STAT_MIN_AXES,
  chartTypeSchema,
  playerNameSchema,
  statNameSchema,
  type ChartType,
} from '@shared/contracts.ts';
import { clampValue, validateScaleRange } from '@/lib/scale/index.ts';

const MAX_ENCODED_SHARE_LENGTH = 4096;

const shareAxisSchema = z.object({
  id: z.string().max(64).optional(),
  name: statNameSchema,
  value: z.number().finite(),
});

const shareCompareSeriesSchema = z.object({
  name: playerNameSchema,
  values: z.array(z.number().finite()).max(STAT_ABSOLUTE_MAX_AXES),
});

export const shareStateSchema = z
  .object({
    v: z.literal(1),
    chart: chartTypeSchema,
    playerName: playerNameSchema,
    scaleMin: z.number().finite(),
    scaleMax: z.number().finite(),
    axes: z.array(shareAxisSchema).min(STAT_MIN_AXES).max(STAT_ABSOLUTE_MAX_AXES),
    compare: z.array(shareCompareSeriesSchema).max(2),
  })
  .refine((data) => validateScaleRange(data.scaleMin, data.scaleMax).ok, {
    message: 'Invalid share scale range',
    path: ['scaleMax'],
  });

export interface ShareAxisState {
  id?: string | undefined;
  name: string;
  value: number;
}

export interface ShareCompareSeries {
  name: string;
  values: number[];
}

export interface StatsLabShareState {
  chart: ChartType;
  playerName: string;
  scaleMin: number;
  scaleMax: number;
  axes: ShareAxisState[];
  compare: ShareCompareSeries[];
}

export type DecodeShareResult =
  { ok: true; state: StatsLabShareState } | { ok: false; reason: string };

export function encodeStatsLabShareState(state: StatsLabShareState): string {
  const payload = {
    v: 1 as const,
    chart: state.chart,
    playerName: state.playerName,
    scaleMin: state.scaleMin,
    scaleMax: state.scaleMax,
    axes: state.axes.slice(0, STAT_ABSOLUTE_MAX_AXES).map((axis) => ({
      ...(axis.id ? { id: axis.id } : {}),
      name: axis.name,
      value: clampValue(axis.value, state.scaleMin, state.scaleMax),
    })),
    compare: state.compare.slice(0, 2).map((series) => ({
      name: series.name,
      values: state.axes.map((_, index) =>
        clampValue(series.values[index] ?? state.scaleMin, state.scaleMin, state.scaleMax),
      ),
    })),
  };

  return compressToEncodedURIComponent(JSON.stringify(payload));
}

export function decodeStatsLabShareState(encoded: string): DecodeShareResult {
  if (!encoded || encoded.length > MAX_ENCODED_SHARE_LENGTH) {
    return { ok: false, reason: 'Share link data is empty or exceeds the safe length limit' };
  }

  let jsonText: string | null;
  try {
    jsonText = decompressFromEncodedURIComponent(encoded);
  } catch {
    return { ok: false, reason: 'Share link could not be decoded' };
  }

  if (!jsonText) {
    return { ok: false, reason: 'Share link payload is invalid or corrupted' };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonText) as unknown;
  } catch {
    return { ok: false, reason: 'Share link JSON is malformed' };
  }

  const parsed = shareStateSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return { ok: false, reason: 'Share link failed schema validation' };
  }

  const { scaleMin, scaleMax } = parsed.data;
  const seenNames = new Set<string>();
  const axes: ShareAxisState[] = [];
  for (const axis of parsed.data.axes) {
    const key = axis.name.toLowerCase();
    if (seenNames.has(key)) {
      return { ok: false, reason: 'Share link contains duplicate stat names' };
    }
    seenNames.add(key);
    axes.push({
      id: axis.id,
      name: axis.name,
      value: clampValue(axis.value, scaleMin, scaleMax),
    });
  }

  const compare: ShareCompareSeries[] = parsed.data.compare.map((series) => ({
    name: series.name,
    values: axes.map((_, index) =>
      clampValue(series.values[index] ?? scaleMin, scaleMin, scaleMax),
    ),
  }));

  return {
    ok: true,
    state: {
      chart: parsed.data.chart,
      playerName: parsed.data.playerName,
      scaleMin,
      scaleMax,
      axes,
      compare,
    },
  };
}
