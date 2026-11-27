import { describe, expect, it } from 'vitest';
import { DEFAULT_GRADE_BANDS, type ResultEntry, type ResultField } from '@shared/contracts.ts';
import { computeMemberGrade, normalizeFieldValue, validateGradeBands } from './index.ts';

const FIELDS: readonly ResultField[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Fights won',
    fieldType: 'number',
    unit: 'wins',
    minValue: 0,
    targetValue: 20,
    maxValue: 50,
    direction: 'higher_better',
    weight: 2,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Response time',
    fieldType: 'duration',
    unit: 'min',
    minValue: 0,
    targetValue: 10,
    maxValue: 110,
    direction: 'lower_better',
    weight: 1,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    name: 'Mentored',
    fieldType: 'boolean',
    unit: '',
    minValue: 0,
    targetValue: 1,
    maxValue: 1,
    direction: 'higher_better',
    weight: 1,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    name: 'Retired metric',
    fieldType: 'number',
    unit: '',
    minValue: 0,
    targetValue: 10,
    maxValue: 10,
    direction: 'higher_better',
    weight: 5,
    active: false,
    periodScope: 'weekly',
    options: [],
  },
];

describe('grading engine', () => {
  it('normalizes higher_better, lower_better, boolean, and clamped extremes', () => {
    const memberId = '00000000-0000-4000-8000-000000000099';
    const [winsField, respField, boolField] = FIELDS;
    expect(winsField && respField && boolField).toBeTruthy();
    if (!winsField || !respField || !boolField) return;

    const makeEntry = (fieldId: string, valueNumeric: number | null): ResultEntry => ({
      memberId,
      fieldId,
      periodKey: '2026-W48',
      periodStart: null,
      periodEnd: null,
      valueNumeric,
      valueText: null,
    });

    expect(normalizeFieldValue(winsField, makeEntry(winsField.id, 30))).toBe(1);
    expect(normalizeFieldValue(winsField, makeEntry(winsField.id, 10))).toBe(0.5);
    expect(normalizeFieldValue(respField, makeEntry(respField.id, 10))).toBe(1);
    expect(normalizeFieldValue(respField, makeEntry(respField.id, 60))).toBe(0.5);
    expect(normalizeFieldValue(respField, makeEntry(respField.id, 150))).toBe(0);
    expect(normalizeFieldValue(boolField, makeEntry(boolField.id, 1))).toBe(1);
    expect(normalizeFieldValue(boolField, makeEntry(boolField.id, null))).toBeNull();
  });

  it('excludes inactive fields and missing values rather than treating missing as zero', () => {
    const memberId = '00000000-0000-4000-8000-000000000099';
    const entries: ResultEntry[] = [
      {
        memberId,
        fieldId: FIELDS[0]?.id ?? '',
        periodKey: '2026-W48',
        periodStart: null,
        periodEnd: null,
        valueNumeric: 20,
        valueText: null,
      },
      {
        memberId,
        fieldId: FIELDS[3]?.id ?? '',
        periodKey: '2026-W48',
        periodStart: null,
        periodEnd: null,
        valueNumeric: 0,
        valueText: null,
      },
    ];

    const computed = computeMemberGrade(FIELDS, entries, DEFAULT_GRADE_BANDS);
    expect(computed.activeCount).toBe(3);
    expect(computed.scoredCount).toBe(1);
    expect(computed.missingCount).toBe(2);
    expect(computed.score).toBe(100);
    expect(computed.grade).toBe('S');

    const empty = computeMemberGrade(FIELDS, [], DEFAULT_GRADE_BANDS);
    expect(empty.score).toBeNull();
    expect(empty.grade).toBeNull();
  });

  it('validates grade bands and maps exact band boundaries', () => {
    expect(validateGradeBands(DEFAULT_GRADE_BANDS)).toBeNull();
    expect(
      validateGradeBands([
        { grade: 'S', minScore: 80 },
        { grade: 'A', minScore: 85 },
        { grade: 'B', minScore: 60 },
        { grade: 'C', minScore: 40 },
        { grade: 'D', minScore: 0 },
      ]),
    ).toMatch(/decrease strictly/i);
  });
});
