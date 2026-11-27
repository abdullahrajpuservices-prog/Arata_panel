import { describe, expect, it } from 'vitest';
import { compressToEncodedURIComponent } from 'lz-string';
import { decodeStatsLabShareState, encodeStatsLabShareState } from './index.ts';

describe('Stats Lab share URL state encoding and validation', () => {
  it('roundtrips valid compressed share state and clamps out-of-range numbers', () => {
    const encoded = encodeStatsLabShareState({
      chart: 'radar',
      playerName: 'Arata Lead',
      scaleMin: 0,
      scaleMax: 100,
      axes: [
        { name: 'Adaptability', value: 140 },
        { name: 'Weave', value: -20 },
        { name: 'Movement', value: 78 },
      ],
      compare: [{ name: 'Clan Avg', values: [65, 250, 70] }],
    });

    const decoded = decodeStatsLabShareState(encoded);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.state.axes.map((a) => a.value)).toEqual([100, 0, 78]);
      expect(decoded.state.compare[0]?.values).toEqual([65, 100, 70]);
    }
  });

  it('rejects tampered, oversized, XSS-injected, or invalid-axis share links safely', () => {
    expect(decodeStatsLabShareState('corrupted-garbage').ok).toBe(false);
    expect(decodeStatsLabShareState('x'.repeat(5000)).ok).toBe(false);

    const xssPayload = compressToEncodedURIComponent(
      JSON.stringify({
        v: 1,
        chart: 'radar',
        playerName: '<img src=x onerror=alert(1)>',
        scaleMin: 0,
        scaleMax: 100,
        axes: [
          { name: 'IQ', value: 50 },
          { name: 'Weave', value: 50 },
          { name: 'Movement', value: 50 },
        ],
        compare: [],
      }),
    );
    expect(decodeStatsLabShareState(xssPayload).ok).toBe(false);

    const tooFewAxes = compressToEncodedURIComponent(
      JSON.stringify({
        v: 1,
        chart: 'radar',
        playerName: 'Valid',
        scaleMin: 0,
        scaleMax: 100,
        axes: [
          { name: 'IQ', value: 50 },
          { name: 'Weave', value: 50 },
        ],
        compare: [],
      }),
    );
    expect(decodeStatsLabShareState(tooFewAxes).ok).toBe(false);
  });
});
