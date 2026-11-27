import type { GradeBand, GradeLetter, ResultEntry, ResultField } from '@shared/contracts.ts';
import type { BadgeVariant } from '@/components/ui/Badge.tsx';

export interface FieldBreakdown {
  fieldId: string;
  fieldName: string;
  weight: number;
  normalized: number | null;
  rawDisplay: string;
  contributionPoints: number;
  missing: boolean;
}

export interface ComputedMemberGrade {
  score: number | null;
  grade: GradeLetter | null;
  scoredCount: number;
  missingCount: number;
  activeCount: number;
  breakdowns: FieldBreakdown[];
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function normalizeFieldValue(field: ResultField, entry: ResultEntry): number | null {
  let raw: number;

  if (field.fieldType === 'dropdown') {
    const label = entry.valueText?.trim().toLowerCase();
    const matched = label
      ? field.options.find((opt) => opt.label.trim().toLowerCase() === label)
      : undefined;
    if (matched) {
      raw = matched.points;
    } else if (entry.valueNumeric !== null && Number.isFinite(entry.valueNumeric)) {
      raw = entry.valueNumeric;
    } else {
      return null;
    }
  } else if (field.fieldType === 'boolean') {
    if (entry.valueNumeric === null || !Number.isFinite(entry.valueNumeric)) return null;
    raw = entry.valueNumeric >= 0.5 ? 1 : 0;
  } else {
    if (entry.valueNumeric === null || !Number.isFinite(entry.valueNumeric)) return null;
    raw = entry.valueNumeric;
  }

  if (field.direction === 'higher_better') {
    const upper = field.targetValue > field.minValue ? field.targetValue : field.maxValue;
    const span = upper - field.minValue;
    if (span <= 0) return raw >= upper ? 1 : 0;
    return clamp01((raw - field.minValue) / span);
  }

  const lower =
    field.targetValue >= field.minValue && field.targetValue < field.maxValue
      ? field.targetValue
      : field.minValue;
  const span = field.maxValue - lower;
  if (span <= 0) return raw <= lower ? 1 : 0;
  return clamp01((field.maxValue - raw) / span);
}

export function formatResultValue(field: ResultField, entry: ResultEntry | undefined): string {
  if (!entry) return 'Missing';
  if (field.fieldType === 'boolean') {
    if (entry.valueNumeric === null) return 'Missing';
    return entry.valueNumeric >= 0.5 ? 'Yes' : 'No';
  }
  if (field.fieldType === 'dropdown') {
    return (
      entry.valueText ?? (entry.valueNumeric !== null ? String(entry.valueNumeric) : 'Missing')
    );
  }
  if (entry.valueNumeric === null) return 'Missing';
  return field.unit ? `${entry.valueNumeric} ${field.unit}` : String(entry.valueNumeric);
}

export function mapScoreToGrade(score: number, gradeBands: ReadonlyArray<GradeBand>): GradeLetter {
  const sorted = [...gradeBands].sort((a, b) => b.minScore - a.minScore);
  for (const band of sorted) {
    if (score >= band.minScore) return band.grade;
  }
  return 'D';
}

export function computeMemberGrade(
  fields: ReadonlyArray<ResultField>,
  entries: ReadonlyArray<ResultEntry>,
  gradeBands: ReadonlyArray<GradeBand>,
): ComputedMemberGrade {
  const activeFields = fields.filter((field) => field.active);
  const entryByField = new Map(entries.map((entry) => [entry.fieldId, entry]));

  let weightedSum = 0;
  let scoredWeight = 0;
  let scoredCount = 0;
  let missingCount = 0;
  const breakdowns: FieldBreakdown[] = [];

  for (const field of activeFields) {
    const entry = entryByField.get(field.id);
    const normalized = entry ? normalizeFieldValue(field, entry) : null;
    if (normalized === null) {
      missingCount += 1;
      breakdowns.push({
        fieldId: field.id,
        fieldName: field.name,
        weight: field.weight,
        normalized: null,
        rawDisplay: 'Missing',
        contributionPoints: 0,
        missing: true,
      });
      continue;
    }

    scoredCount += 1;
    weightedSum += field.weight * normalized;
    scoredWeight += field.weight;
    breakdowns.push({
      fieldId: field.id,
      fieldName: field.name,
      weight: field.weight,
      normalized,
      rawDisplay: formatResultValue(field, entry),
      contributionPoints: Math.round(normalized * 1000) / 10,
      missing: false,
    });
  }

  if (scoredCount === 0 || scoredWeight <= 0) {
    return {
      score: null,
      grade: null,
      scoredCount,
      missingCount,
      activeCount: activeFields.length,
      breakdowns,
    };
  }

  const score = Math.round(((weightedSum / scoredWeight) * 100 + Number.EPSILON) * 10) / 10;
  return {
    score,
    grade: mapScoreToGrade(score, gradeBands),
    scoredCount,
    missingCount,
    activeCount: activeFields.length,
    breakdowns,
  };
}

export function validateGradeBands(bands: ReadonlyArray<GradeBand>): string | null {
  const expectedOrder: readonly GradeLetter[] = ['S', 'A', 'B', 'C', 'D'];
  if (bands.length !== expectedOrder.length) {
    return 'All 5 grade bands (S, A, B, C, D) are required.';
  }
  const byGrade = new Map(bands.map((band) => [band.grade, band.minScore]));
  let previous = 101;
  for (const grade of expectedOrder) {
    const score = byGrade.get(grade);
    if (score === undefined || !Number.isFinite(score)) {
      return `Missing threshold for grade ${grade}.`;
    }
    if (score >= previous) {
      return 'Grade thresholds must decrease strictly from S down to D.';
    }
    previous = score;
  }
  if ((byGrade.get('D') ?? -1) !== 0) {
    return 'Grade D minimum threshold must remain 0.';
  }
  return null;
}

export function gradeBadgeVariant(grade: GradeLetter | null): BadgeVariant {
  if (grade === 'S') return 'gold';
  if (grade === 'A' || grade === 'B') return 'crimson';
  if (grade === 'C') return 'neutral';
  return 'outline';
}
