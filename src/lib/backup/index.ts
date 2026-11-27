import {
  backupDataSchema,
  backupPayloadSchema,
  type BackupData,
  type BackupPayload,
  type PanelDataSnapshot,
} from '@shared/contracts.ts';

function sortJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJsonValue);
  }
  if (typeof value === 'object' && value !== null) {
    const sorted: Record<string, unknown> = {};
    const keys = Object.keys(value).sort();
    const record = value as Record<string, unknown>;
    for (const key of keys) {
      sorted[key] = sortJsonValue(record[key]);
    }
    return sorted;
  }
  return value;
}

export function canonicalStringify(value: unknown): string {
  return JSON.stringify(sortJsonValue(value));
}

export async function computeBackupChecksum(data: BackupData): Promise<string> {
  const encoded = new TextEncoder().encode(canonicalStringify(data));
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function createBackupPayload(data: BackupData): Promise<BackupPayload> {
  const validated = backupDataSchema.parse(data);
  const checksum = await computeBackupChecksum(validated);
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    checksum,
    data: validated,
  };
}

export async function parseAndVerifyBackup(
  rawJson: string,
): Promise<{ ok: true; payload: BackupPayload } | { ok: false; error: string }> {
  let raw: unknown;
  try {
    raw = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.' };
  }

  const parsed = backupPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Backup file does not match ARATA schema v1.',
    };
  }

  const expectedChecksum = await computeBackupChecksum(parsed.data.data);
  if (expectedChecksum !== parsed.data.checksum) {
    return {
      ok: false,
      error: 'Backup checksum mismatch — file may be corrupted or tampered with.',
    };
  }

  return { ok: true, payload: parsed.data };
}

export interface BackupDiffRow {
  label: string;
  currentCount: number;
  incomingCount: number;
}

export function computeBackupDiff(
  current: PanelDataSnapshot,
  incoming: BackupData,
): BackupDiffRow[] {
  return [
    {
      label: 'Members',
      currentCount: current.members.length,
      incomingCount: incoming.members.length,
    },
    { label: 'Roles', currentCount: current.roles.length, incomingCount: incoming.roles.length },
    {
      label: 'Stats Library',
      currentCount: current.stats.length,
      incomingCount: incoming.stats.length,
    },
    {
      label: 'Stat Sets',
      currentCount: current.statSets.length,
      incomingCount: incoming.statSets.length,
    },
    {
      label: 'Result Fields',
      currentCount: current.resultFields.length,
      incomingCount: incoming.resultFields.length,
    },
    {
      label: 'Results',
      currentCount: current.results.length,
      incomingCount: incoming.results.length,
    },
    { label: 'Wars', currentCount: current.wars.length, incomingCount: incoming.wars.length },
    {
      label: 'Achievements',
      currentCount: current.achievements.length,
      incomingCount: incoming.achievements.length,
    },
  ];
}
