import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRADE_BANDS,
  DEFAULT_PUBLIC_SETTINGS,
  type BackupData,
} from '@shared/contracts.ts';
import { createBackupPayload, parseAndVerifyBackup } from './index.ts';

const SAMPLE_DATA: BackupData = {
  settings: DEFAULT_PUBLIC_SETTINGS,
  publishedStatsLab: null,
  stats: [
    {
      id: '00000000-0000-4000-8000-000000000001',
      name: 'IQ',
      description: 'Reads',
    },
  ],
  statSets: [],
  roles: [],
  members: [],
  memberPrivate: [],
  memberStats: [],
  resultFields: [],
  results: [],
  gradeBands: [...DEFAULT_GRADE_BANDS],
  wars: [],
  achievements: [],
  memberAchievements: [],
};

describe('backup and checksum verification', () => {
  it('round-trips valid payloads and rejects tampered or malformed JSON', async () => {
    const payload = await createBackupPayload(SAMPLE_DATA);
    const verified = await parseAndVerifyBackup(JSON.stringify(payload));
    expect(verified.ok).toBe(true);

    const tampered = {
      ...payload,
      data: { ...payload.data, stats: [] },
    };
    const rejectedChecksum = await parseAndVerifyBackup(JSON.stringify(tampered));
    expect(rejectedChecksum.ok).toBe(false);
    if (!rejectedChecksum.ok) {
      expect(rejectedChecksum.error).toMatch(/checksum/i);
    }

    const corrupt = await parseAndVerifyBackup('{not valid json');
    expect(corrupt.ok).toBe(false);
  });
});
