import { describe, expect, it } from 'vitest';
import {
  canAddAxis,
  canRemoveAxis,
  clampValue,
  computeCompositeScore,
  findTopStatIds,
  normalizeValue,
  previewGradeLetter,
  stepForScale,
  validateScaleRange,
} from './index.ts';

describe('Stats Lab scale math and axis limits', () => {
  it('clamps, normalizes, and selects appropriate step sizes', () => {
    expect(clampValue(150, 0, 100)).toBe(100);
    expect(clampValue(-10, 0, 10)).toBe(0);
    expect(clampValue(Number.NaN, 5, 10)).toBe(5);

    expect(normalizeValue(50, 0, 100)).toBe(0.5);
    expect(normalizeValue(5, 0, 10)).toBe(0.5);
    expect(normalizeValue(200, 0, 100)).toBe(1);

    expect(stepForScale(0, 10)).toBe(0.5);
    expect(stepForScale(0, 100)).toBe(1);
  });

  it('validates custom scale bounds', () => {
    expect(validateScaleRange(0, 100)).toEqual({ ok: true, min: 0, max: 100 });
    expect(validateScaleRange(50, 50).ok).toBe(false);
    expect(validateScaleRange(10, 5).ok).toBe(false);
    expect(validateScaleRange(0, 0.5).ok).toBe(false);
    expect(validateScaleRange(-2000, 100).ok).toBe(false);
  });

  it('enforces axis minimum of 3 and configured max up to 10', () => {
    expect(canRemoveAxis(3)).toBe(false);
    expect(canRemoveAxis(4)).toBe(true);
    expect(canAddAxis(7, 8)).toBe(true);
    expect(canAddAxis(8, 8)).toBe(false);
    expect(canAddAxis(9, 10)).toBe(true);
    expect(canAddAxis(10, 12)).toBe(false);
  });

  it('identifies top stat ties, composite score, and preview grade letters', () => {
    const ids = ['a', 'b', 'c'];
    const values = { a: 92, b: 92, c: 86 };
    expect([...findTopStatIds(values, ids, 0)]).toEqual(['a', 'b']);
    expect([...findTopStatIds({ a: 0, b: 0, c: 0 }, ids, 0)]).toEqual([]);

    const score = computeCompositeScore(values, ids, 0, 100);
    expect(score).toBe(90);
    expect(previewGradeLetter(90)).toBe('S');
    expect(previewGradeLetter(75)).toBe('A');
    expect(previewGradeLetter(60)).toBe('B');
    expect(previewGradeLetter(40)).toBe('C');
    expect(previewGradeLetter(39.9)).toBe('D');
  });
});
