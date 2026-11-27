import { describe, expect, it } from 'vitest';
import type { StatItem } from '@shared/contracts.ts';
import { validateStatDraft } from './stat-validation.ts';

const EXISTING: StatItem[] = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Adaptability', description: '' },
  { id: '00000000-0000-4000-8000-000000000002', name: 'Battle IQ', description: '' },
];

describe('stat draft validation', () => {
  it('trims valid names and rejects empty, oversized, markup, and duplicate names', () => {
    expect(validateStatDraft('  Spacing  ', 'Footwork control', EXISTING)).toEqual({
      ok: true,
      name: 'Spacing',
      description: 'Footwork control',
    });

    expect(validateStatDraft('   ', '', EXISTING).ok).toBe(false);
    expect(validateStatDraft('A'.repeat(21), '', EXISTING).ok).toBe(false);
    expect(validateStatDraft('<script>', '', EXISTING).ok).toBe(false);
    expect(validateStatDraft('adaptability', '', EXISTING).ok).toBe(false);
    expect(validateStatDraft('Adaptability', 'Updated desc', EXISTING, EXISTING[0]?.id)).toEqual({
      ok: true,
      name: 'Adaptability',
      description: 'Updated desc',
    });
  });
});
