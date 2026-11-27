import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AdminStore } from '@shared/admin-types.ts';
import type { AuditEntry, AuthStore, CredentialRecord, FailureRecord } from '@shared/auth-types.ts';
import {
  DEFAULT_GRADE_BANDS,
  DEFAULT_PUBLIC_SETTINGS,
  gradeBandSchema,
  publicSettingsSchema,
  publishedStatsLabSchema,
  type Achievement,
  type AdminAction,
  type AuditListResponse,
  type AuditLogRow,
  type GradeBand,
  type Member,
  type MemberAchievement,
  type MemberPrivate,
  type MemberStatEntry,
  type PanelDataSnapshot,
  type PublicSettings,
  type ResultEntry,
  type ResultField,
  type Role,
  type StatItem,
  type StatSet,
  type War,
} from '@shared/contracts.ts';
import { filterSnapshotForVisitor } from '@shared/panel-snapshot.ts';
import { z } from 'zod';
import type { StatsLabSnapshot } from '../../ports/index.ts';

interface LocalDbSchema extends DBSchema {
  kv: {
    key: string;
    value: { key: string; value: unknown };
  };
  login_attempts: {
    key: number;
    value: FailureRecord & { id?: number };
    indexes: { by_ip_hash: string };
  };
  audit_log: {
    key: number;
    value: AuditEntry & { id?: number; createdAtMs: number };
  };
  stats_library: {
    key: string;
    value: StatItem;
  };
  stat_sets: {
    key: string;
    value: StatSet;
  };
  roles: {
    key: string;
    value: Role;
  };
  members: {
    key: string;
    value: Member;
  };
  member_private: {
    key: string;
    value: MemberPrivate;
  };
  member_stats: {
    key: string;
    value: { key: string; entry: MemberStatEntry };
  };
  result_fields: {
    key: string;
    value: ResultField;
  };
  results: {
    key: string;
    value: { key: string; entry: ResultEntry };
  };
  wars: {
    key: string;
    value: War;
  };
  achievements: {
    key: string;
    value: Achievement;
  };
  member_achievements: {
    key: string;
    value: { key: string; entry: MemberAchievement };
  };
}

const DB_NAME = 'arata-panel-local';
const DB_VERSION = 3;
const CREDENTIAL_KEY = 'admin_credential';
const PUBLIC_SETTINGS_KEY = 'public_settings';
const PUBLISHED_STATS_LAB_KEY = 'stats_lab_published';
const GRADE_BANDS_KEY = 'grade_bands';
const SEEDED_FLAG_KEY = 'panel_seeded_v3';

const DEFAULT_STATS: readonly StatItem[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Adaptability',
    description: 'Adjusting tempo and spacing across matchups',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'IQ',
    description: 'Macro decisions, cooldown tracking, and reads',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    name: 'Battle IQ',
    description: 'Mid-exchange decision speed under pressure',
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    name: 'Weave',
    description: 'Evasive spacing and counter-timing',
  },
  {
    id: '00000000-0000-4000-8000-000000000005',
    name: 'Mix Up',
    description: 'Offense variation and feint layering',
  },
  {
    id: '00000000-0000-4000-8000-000000000006',
    name: 'Movement',
    description: 'Positioning, dashes, and angle control',
  },
  {
    id: '00000000-0000-4000-8000-000000000007',
    name: 'Team Fight',
    description: 'Peel, focus fire, and war coordination',
  },
];

const DEFAULT_STAT_SET: StatSet = {
  id: '00000000-0000-4000-8000-000000000101',
  name: 'Ishin Core',
  statIds: DEFAULT_STATS.map((stat) => stat.id),
  scaleMin: 0,
  scaleMax: 100,
};

const DEFAULT_ROLES: readonly Role[] = [
  {
    id: '00000000-0000-4000-8000-000000000201',
    name: 'Leader',
    color: '#FFC400',
    icon: 'crown',
    position: 0,
    permissions: [
      'edit_members',
      'edit_stats',
      'edit_results',
      'manage_roles',
      'manage_quizzes',
      'view_logs',
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    name: 'Co-Leader',
    color: '#E3151A',
    icon: 'swords',
    position: 1,
    permissions: [
      'edit_members',
      'edit_stats',
      'edit_results',
      'manage_roles',
      'manage_quizzes',
      'view_logs',
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000203',
    name: 'Officer',
    color: '#FF4A4D',
    icon: 'shield',
    position: 2,
    permissions: ['edit_members', 'edit_stats', 'edit_results', 'manage_quizzes'],
  },
  {
    id: '00000000-0000-4000-8000-000000000204',
    name: 'Elite',
    color: '#F2EFE8',
    icon: 'flame',
    position: 3,
    permissions: ['edit_stats'],
  },
  {
    id: '00000000-0000-4000-8000-000000000205',
    name: 'Member',
    color: '#C9C9CE',
    icon: 'user',
    position: 4,
    permissions: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000206',
    name: 'Recruit',
    color: '#9A9AA4',
    icon: 'sparkles',
    position: 5,
    permissions: [],
  },
];

const DEFAULT_RESULT_FIELDS: readonly ResultField[] = [
  {
    id: '00000000-0000-4000-8000-000000000301',
    name: 'Fights won',
    fieldType: 'number',
    unit: 'wins',
    minValue: 0,
    targetValue: 20,
    maxValue: 50,
    direction: 'higher_better',
    weight: 1.5,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000302',
    name: 'Fights lost',
    fieldType: 'number',
    unit: 'losses',
    minValue: 0,
    targetValue: 0,
    maxValue: 20,
    direction: 'lower_better',
    weight: 1.0,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000303',
    name: 'Wars joined',
    fieldType: 'number',
    unit: 'wars',
    minValue: 0,
    targetValue: 4,
    maxValue: 10,
    direction: 'higher_better',
    weight: 1.2,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000304',
    name: 'Wars won',
    fieldType: 'number',
    unit: 'wars',
    minValue: 0,
    targetValue: 3,
    maxValue: 10,
    direction: 'higher_better',
    weight: 1.5,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000305',
    name: 'Discord response time',
    fieldType: 'duration',
    unit: 'min',
    minValue: 0,
    targetValue: 10,
    maxValue: 120,
    direction: 'lower_better',
    weight: 0.8,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000306',
    name: 'Attendance',
    fieldType: 'number',
    unit: '%',
    minValue: 0,
    targetValue: 90,
    maxValue: 100,
    direction: 'higher_better',
    weight: 1.5,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000307',
    name: 'Training sessions',
    fieldType: 'number',
    unit: 'sessions',
    minValue: 0,
    targetValue: 3,
    maxValue: 10,
    direction: 'higher_better',
    weight: 1.0,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000308',
    name: 'Events joined',
    fieldType: 'number',
    unit: 'events',
    minValue: 0,
    targetValue: 2,
    maxValue: 10,
    direction: 'higher_better',
    weight: 1.0,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000309',
    name: 'Activity days per week',
    fieldType: 'number',
    unit: 'days',
    minValue: 0,
    targetValue: 5,
    maxValue: 7,
    direction: 'higher_better',
    weight: 1.0,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000310',
    name: 'Conduct rating',
    fieldType: 'rating',
    unit: 'pts',
    minValue: 1,
    targetValue: 5,
    maxValue: 5,
    direction: 'higher_better',
    weight: 1.2,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
  {
    id: '00000000-0000-4000-8000-000000000311',
    name: 'Mentored a recruit',
    fieldType: 'boolean',
    unit: '',
    minValue: 0,
    targetValue: 1,
    maxValue: 1,
    direction: 'higher_better',
    weight: 0.6,
    active: true,
    periodScope: 'weekly',
    options: [],
  },
];

const DEFAULT_ACHIEVEMENTS: readonly Achievement[] = [
  {
    id: '00000000-0000-4000-8000-000000000401',
    slug: 'first-victory',
    name: 'First Victory',
    description: 'Win at least 1 recorded clan war.',
    rule: { kind: 'wars_won', threshold: 1 },
    badgeVariant: 'crimson',
  },
  {
    id: '00000000-0000-4000-8000-000000000402',
    slug: 'ten-wars',
    name: 'Ten Wars',
    description: 'Participate in 10 clan wars.',
    rule: { kind: 'wars_joined', threshold: 10 },
    badgeVariant: 'gold',
  },
  {
    id: '00000000-0000-4000-8000-000000000403',
    slug: 'fast-responder',
    name: 'Fast Responder',
    description: 'Respond within 15 minutes on average in a period.',
    rule: {
      kind: 'result_field',
      fieldName: 'Discord response time',
      operator: 'lte',
      threshold: 15,
    },
    badgeVariant: 'bone',
  },
  {
    id: '00000000-0000-4000-8000-000000000404',
    slug: 'iron-attendance',
    name: 'Iron Attendance',
    description: 'Maintain 90% or higher attendance in a period.',
    rule: { kind: 'result_field', fieldName: 'Attendance', operator: 'gte', threshold: 90 },
    badgeVariant: 'crimson',
  },
  {
    id: '00000000-0000-4000-8000-000000000405',
    slug: 's-rank-sovereign',
    name: 'S-Rank Sovereign',
    description: 'Achieve an S rank score of 90 or above in a period.',
    rule: { kind: 'grade_min', minScore: 90 },
    badgeVariant: 'gold',
  },
];

const DEFAULT_MEMBERS: readonly Member[] = [
  {
    id: '00000000-0000-4000-8000-000000000501',
    displayName: 'Kuroda',
    robloxUsername: 'Kuroda_Ishin',
    status: 'Active',
    joinDate: '2026-06-15',
    tags: ['Shotcaller', 'Duelist'],
    deletedAt: null,
    roleIds: ['00000000-0000-4000-8000-000000000201'],
  },
  {
    id: '00000000-0000-4000-8000-000000000502',
    displayName: 'Shiranui',
    robloxUsername: 'Shiranui_X',
    status: 'Active',
    joinDate: '2026-07-02',
    tags: ['Frontline', 'War Lead'],
    deletedAt: null,
    roleIds: ['00000000-0000-4000-8000-000000000202'],
  },
  {
    id: '00000000-0000-4000-8000-000000000503',
    displayName: 'Vesper',
    robloxUsername: 'VesperBlade',
    status: 'Active',
    joinDate: '2026-08-19',
    tags: ['Flank', 'Mentor'],
    deletedAt: null,
    roleIds: ['00000000-0000-4000-8000-000000000204'],
  },
  {
    id: '00000000-0000-4000-8000-000000000504',
    displayName: 'Renji',
    robloxUsername: 'Renji_09',
    status: 'Trial',
    joinDate: '2026-11-10',
    tags: ['Initiate'],
    deletedAt: null,
    roleIds: ['00000000-0000-4000-8000-000000000206'],
  },
];

const DEFAULT_MEMBER_PRIVATE: readonly MemberPrivate[] = [
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    discordTag: 'kuroda#0001',
    notes: 'Clan founder and primary draft caller.',
  },
  {
    memberId: '00000000-0000-4000-8000-000000000502',
    discordTag: 'shiranui#1002',
    notes: 'Handles scrim scheduling and weekly roster reviews.',
  },
  {
    memberId: '00000000-0000-4000-8000-000000000503',
    discordTag: 'vesper#4410',
    notes: 'Reliable substitute and training mentor.',
  },
  {
    memberId: '00000000-0000-4000-8000-000000000504',
    discordTag: 'renji_priv#7788',
    notes: 'PRIVATE_TRIAL_NOTE: Needs counter-spacing drills before promotion.',
  },
];

const DEFAULT_MEMBER_STATS: readonly MemberStatEntry[] = [
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    statId: '00000000-0000-4000-8000-000000000001',
    value: 92,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    statId: '00000000-0000-4000-8000-000000000002',
    value: 95,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    statId: '00000000-0000-4000-8000-000000000003',
    value: 90,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    statId: '00000000-0000-4000-8000-000000000004',
    value: 84,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    statId: '00000000-0000-4000-8000-000000000005',
    value: 91,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    statId: '00000000-0000-4000-8000-000000000006',
    value: 88,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    statId: '00000000-0000-4000-8000-000000000007',
    value: 96,
  },
];

const DEFAULT_RESULTS: readonly ResultEntry[] = [
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    fieldId: '00000000-0000-4000-8000-000000000301',
    periodKey: '2026-W48',
    periodStart: '2026-11-23',
    periodEnd: '2026-11-29',
    valueNumeric: 19,
    valueText: null,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    fieldId: '00000000-0000-4000-8000-000000000306',
    periodKey: '2026-W48',
    periodStart: '2026-11-23',
    periodEnd: '2026-11-29',
    valueNumeric: 96,
    valueText: null,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000501',
    fieldId: '00000000-0000-4000-8000-000000000305',
    periodKey: '2026-W48',
    periodStart: '2026-11-23',
    periodEnd: '2026-11-29',
    valueNumeric: 8,
    valueText: null,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000502',
    fieldId: '00000000-0000-4000-8000-000000000301',
    periodKey: '2026-W48',
    periodStart: '2026-11-23',
    periodEnd: '2026-11-29',
    valueNumeric: 16,
    valueText: null,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000502',
    fieldId: '00000000-0000-4000-8000-000000000306',
    periodKey: '2026-W48',
    periodStart: '2026-11-23',
    periodEnd: '2026-11-29',
    valueNumeric: 88,
    valueText: null,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000503',
    fieldId: '00000000-0000-4000-8000-000000000301',
    periodKey: '2026-W48',
    periodStart: '2026-11-23',
    periodEnd: '2026-11-29',
    valueNumeric: 12,
    valueText: null,
  },
  {
    memberId: '00000000-0000-4000-8000-000000000503',
    fieldId: '00000000-0000-4000-8000-000000000306',
    periodKey: '2026-W48',
    periodStart: '2026-11-23',
    periodEnd: '2026-11-29',
    valueNumeric: 72,
    valueText: null,
  },
];

const DEFAULT_WARS: readonly War[] = [
  {
    id: '00000000-0000-4000-8000-000000000601',
    opponent: 'Kurogane Syndicate',
    warDate: '2026-11-24',
    warType: 'Clan War',
    result: 'win',
    score: '5 - 2',
    screenshotUrls: [],
    participants: [
      { memberId: '00000000-0000-4000-8000-000000000501', note: 'MVP callouts round 4' },
      { memberId: '00000000-0000-4000-8000-000000000502', note: 'Frontline anchor' },
      { memberId: '00000000-0000-4000-8000-000000000503', note: 'Clutch 2v1 disengage' },
    ],
  },
];

let dbPromise: Promise<IDBPDatabase<LocalDbSchema>> | undefined;

const STORE_NAMES = [
  'kv',
  'login_attempts',
  'audit_log',
  'stats_library',
  'stat_sets',
  'roles',
  'members',
  'member_private',
  'member_stats',
  'result_fields',
  'results',
  'wars',
  'achievements',
  'member_achievements',
] as const;

function getDb(): Promise<IDBPDatabase<LocalDbSchema>> {
  dbPromise ??= openDB<LocalDbSchema>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('login_attempts')) {
        const attempts = db.createObjectStore('login_attempts', {
          keyPath: 'id',
          autoIncrement: true,
        });
        attempts.createIndex('by_ip_hash', 'ipHash');
      }
      if (!db.objectStoreNames.contains('audit_log')) {
        db.createObjectStore('audit_log', { keyPath: 'id', autoIncrement: true });
      }
      if (!db.objectStoreNames.contains('stats_library')) {
        db.createObjectStore('stats_library', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('stat_sets')) {
        db.createObjectStore('stat_sets', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('roles')) {
        db.createObjectStore('roles', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('members')) {
        db.createObjectStore('members', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('member_private')) {
        db.createObjectStore('member_private', { keyPath: 'memberId' });
      }
      if (!db.objectStoreNames.contains('member_stats')) {
        db.createObjectStore('member_stats', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('result_fields')) {
        db.createObjectStore('result_fields', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('results')) {
        db.createObjectStore('results', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('wars')) {
        db.createObjectStore('wars', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('achievements')) {
        db.createObjectStore('achievements', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('member_achievements')) {
        db.createObjectStore('member_achievements', { keyPath: 'key' });
      }
    },
  });
  return dbPromise;
}

function isCredentialRecord(value: unknown): value is CredentialRecord {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record['saltBase64'] === 'string' &&
    typeof record['hashBase64'] === 'string' &&
    typeof record['iterations'] === 'number' &&
    typeof record['mustChangePassword'] === 'boolean' &&
    (record['lastChangedAtMs'] === undefined || typeof record['lastChangedAtMs'] === 'number')
  );
}

async function ensureDefaults(db: IDBPDatabase<LocalDbSchema>): Promise<void> {
  const statsCount = await db.count('stats_library');
  if (statsCount === 0) {
    const tx = db.transaction(['stats_library', 'stat_sets'], 'readwrite');
    for (const stat of DEFAULT_STATS) {
      await tx.objectStore('stats_library').put(stat);
    }
    if ((await tx.objectStore('stat_sets').count()) === 0) {
      await tx.objectStore('stat_sets').put(DEFAULT_STAT_SET);
    }
    await tx.done;
  }

  const seededFlag = await db.get('kv', SEEDED_FLAG_KEY);
  if (seededFlag?.value === true) return;

  const tx = db.transaction(
    [
      'kv',
      'roles',
      'members',
      'member_private',
      'member_stats',
      'result_fields',
      'results',
      'wars',
      'achievements',
    ],
    'readwrite',
  );

  if ((await tx.objectStore('roles').count()) === 0) {
    for (const role of DEFAULT_ROLES) await tx.objectStore('roles').put(role);
  }
  if ((await tx.objectStore('members').count()) === 0) {
    for (const member of DEFAULT_MEMBERS) await tx.objectStore('members').put(member);
    for (const priv of DEFAULT_MEMBER_PRIVATE) await tx.objectStore('member_private').put(priv);
    for (const ms of DEFAULT_MEMBER_STATS) {
      await tx.objectStore('member_stats').put({
        key: `${ms.memberId}:${ms.statId}`,
        entry: ms,
      });
    }
  }
  if ((await tx.objectStore('result_fields').count()) === 0) {
    for (const rf of DEFAULT_RESULT_FIELDS) await tx.objectStore('result_fields').put(rf);
  }
  if ((await tx.objectStore('results').count()) === 0) {
    for (const res of DEFAULT_RESULTS) {
      await tx.objectStore('results').put({
        key: `${res.memberId}:${res.fieldId}:${res.periodKey}`,
        entry: res,
      });
    }
  }
  if ((await tx.objectStore('wars').count()) === 0) {
    for (const war of DEFAULT_WARS) await tx.objectStore('wars').put(war);
  }
  if ((await tx.objectStore('achievements').count()) === 0) {
    for (const ach of DEFAULT_ACHIEVEMENTS) await tx.objectStore('achievements').put(ach);
  }

  const existingBands = await tx.objectStore('kv').get(GRADE_BANDS_KEY);
  if (!existingBands) {
    await tx.objectStore('kv').put({ key: GRADE_BANDS_KEY, value: [...DEFAULT_GRADE_BANDS] });
  }
  await tx.objectStore('kv').put({ key: SEEDED_FLAG_KEY, value: true });
  await tx.done;
}

export function createLocalStores(): {
  authStore: AuthStore;
  adminStore: AdminStore;
  readPublicSettings(): Promise<PublicSettings>;
  readStatsLabData(): Promise<StatsLabSnapshot>;
  readPanelData(isAdmin: boolean): Promise<PanelDataSnapshot>;
} {
  async function writeAudit(entry: AuditEntry): Promise<void> {
    const db = await getDb();
    await db.add('audit_log', { ...entry, createdAtMs: Date.now() });
  }

  const authStore: AuthStore = {
    async readCredential(): Promise<CredentialRecord | null> {
      const db = await getDb();
      const row = await db.get('kv', CREDENTIAL_KEY);
      return row && isCredentialRecord(row.value) ? row.value : null;
    },

    async createCredentialIfAbsent(record: CredentialRecord): Promise<CredentialRecord> {
      const db = await getDb();
      const tx = db.transaction('kv', 'readwrite');
      const existing = await tx.store.get(CREDENTIAL_KEY);
      if (existing && isCredentialRecord(existing.value)) {
        await tx.done;
        return existing.value;
      }
      await tx.store.put({ key: CREDENTIAL_KEY, value: record });
      await tx.done;
      return record;
    },

    async replaceCredential(record: CredentialRecord): Promise<void> {
      const db = await getDb();
      await db.put('kv', { key: CREDENTIAL_KEY, value: record });
    },

    async listFailureTimestamps(ipHash: string, sinceMs: number): Promise<number[]> {
      const db = await getDb();
      const rows = await db.getAllFromIndex('login_attempts', 'by_ip_hash', ipHash);
      return rows.map((row) => row.attemptedAtMs).filter((ts) => ts >= sinceMs);
    },

    async recordFailure(failure: FailureRecord): Promise<void> {
      const db = await getDb();
      await db.add('login_attempts', failure);
    },

    recordAudit: writeAudit,
  };

  async function readPublicSettings(): Promise<PublicSettings> {
    const db = await getDb();
    const row = await db.get('kv', PUBLIC_SETTINGS_KEY);
    if (!row) return DEFAULT_PUBLIC_SETTINGS;
    const parsed = publicSettingsSchema.safeParse(row.value);
    return parsed.success ? parsed.data : DEFAULT_PUBLIC_SETTINGS;
  }

  async function readStatsLabData(): Promise<StatsLabSnapshot> {
    const db = await getDb();
    await ensureDefaults(db);
    const [stats, statSets, settings, publishedRow] = await Promise.all([
      db.getAll('stats_library'),
      db.getAll('stat_sets'),
      readPublicSettings(),
      db.get('kv', PUBLISHED_STATS_LAB_KEY),
    ]);
    const parsedPublished = publishedStatsLabSchema.safeParse(publishedRow?.value);
    return {
      stats,
      statSets,
      published: parsedPublished.success ? parsedPublished.data : null,
      statAxisMax: settings.statAxisMax,
    };
  }

  async function readFullPanelData(): Promise<PanelDataSnapshot> {
    const db = await getDb();
    await ensureDefaults(db);
    const [
      settings,
      publishedRow,
      stats,
      statSets,
      roles,
      members,
      memberPrivate,
      memberStatRows,
      resultFields,
      resultRows,
      gradeBandsRow,
      wars,
      achievements,
      memberAchRows,
    ] = await Promise.all([
      readPublicSettings(),
      db.get('kv', PUBLISHED_STATS_LAB_KEY),
      db.getAll('stats_library'),
      db.getAll('stat_sets'),
      db.getAll('roles'),
      db.getAll('members'),
      db.getAll('member_private'),
      db.getAll('member_stats'),
      db.getAll('result_fields'),
      db.getAll('results'),
      db.get('kv', GRADE_BANDS_KEY),
      db.getAll('wars'),
      db.getAll('achievements'),
      db.getAll('member_achievements'),
    ]);

    const parsedPublished = publishedStatsLabSchema.safeParse(publishedRow?.value);
    const parsedBands = z.array(gradeBandSchema).min(5).safeParse(gradeBandsRow?.value);
    const gradeBands: GradeBand[] = parsedBands.success
      ? parsedBands.data
      : [...DEFAULT_GRADE_BANDS];

    return {
      settings,
      publishedStatsLab: parsedPublished.success ? parsedPublished.data : null,
      stats,
      statSets,
      roles: [...roles].sort((a, b) => a.position - b.position),
      members: members
        .filter((m) => m.deletedAt === null)
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
      memberPrivate,
      memberStats: memberStatRows.map((row) => row.entry),
      resultFields,
      results: resultRows.map((row) => row.entry),
      gradeBands,
      wars: [...wars].sort((a, b) => b.warDate.localeCompare(a.warDate)),
      achievements,
      memberAchievements: memberAchRows.map((row) => row.entry),
    };
  }

  async function readPanelData(isAdmin: boolean): Promise<PanelDataSnapshot> {
    const full = await readFullPanelData();
    return isAdmin ? full : filterSnapshotForVisitor(full);
  }

  async function syncWarCountsLocal(db: IDBPDatabase<LocalDbSchema>, periodKey: string) {
    const [fields, wars] = await Promise.all([db.getAll('result_fields'), db.getAll('wars')]);
    const joinedField = fields.find((f) => f.name.trim().toLowerCase() === 'wars joined');
    const wonField = fields.find((f) => f.name.trim().toLowerCase() === 'wars won');
    if (!joinedField && !wonField) return;

    const counts = new Map<string, { joined: number; won: number }>();
    for (const war of wars) {
      for (const participant of war.participants) {
        const prev = counts.get(participant.memberId) ?? { joined: 0, won: 0 };
        prev.joined += 1;
        if (war.result === 'win') prev.won += 1;
        counts.set(participant.memberId, prev);
      }
    }

    const tx = db.transaction('results', 'readwrite');
    for (const [memberId, totals] of counts) {
      if (joinedField) {
        await tx.store.put({
          key: `${memberId}:${joinedField.id}:${periodKey}`,
          entry: {
            memberId,
            fieldId: joinedField.id,
            periodKey,
            periodStart: null,
            periodEnd: null,
            valueNumeric: totals.joined,
            valueText: null,
          },
        });
      }
      if (wonField) {
        await tx.store.put({
          key: `${memberId}:${wonField.id}:${periodKey}`,
          entry: {
            memberId,
            fieldId: wonField.id,
            periodKey,
            periodStart: null,
            periodEnd: null,
            valueNumeric: totals.won,
            valueText: null,
          },
        });
      }
    }
    await tx.done;
  }

  const adminStore: AdminStore = {
    writeAudit,

    async readAction(action: AdminAction): Promise<unknown> {
      const db = await getDb();
      await ensureDefaults(db);

      if (action.action === 'admin.readPanelData') {
        return readFullPanelData();
      }

      if (action.action === 'audit.list') {
        const limit = action.payload.limit ?? 25;
        const offset = action.payload.offset ?? 0;
        const actionPrefix = action.payload.actionPrefix?.toLowerCase();
        const actorQuery = action.payload.actor?.toLowerCase();

        const all = await db.getAll('audit_log');
        const filtered = [...all]
          .sort((a, b) => b.createdAtMs - a.createdAtMs || (b.id ?? 0) - (a.id ?? 0))
          .filter((row) => {
            if (actionPrefix && !row.action.toLowerCase().startsWith(actionPrefix)) return false;
            if (actorQuery && !row.actor.toLowerCase().includes(actorQuery)) return false;
            return true;
          });

        const rows: AuditLogRow[] = filtered.slice(offset, offset + limit).map((row, idx) => ({
          id: String(row.id ?? offset + idx),
          actor: row.actor,
          tier: row.tier,
          action: row.action,
          entity: row.entity,
          entityId: row.entityId,
          summary: row.summary,
          viaMasterKey: row.viaMasterKey,
          createdAt: new Date(row.createdAtMs).toISOString(),
        }));

        const response: AuditListResponse = { rows, total: filtered.length };
        return response;
      }

      return null;
    },

    async applyAction(action: AdminAction): Promise<void> {
      const db = await getDb();
      await ensureDefaults(db);

      switch (action.action) {
        case 'session.ping':
        case 'admin.readPanelData':
        case 'audit.list':
          return;
        case 'settings.updateVisitorVisibility': {
          const current = await readPublicSettings();
          await db.put('kv', {
            key: PUBLIC_SETTINGS_KEY,
            value: { ...current, visitorVisibility: action.payload },
          });
          return;
        }
        case 'settings.updateStatAxisMax': {
          const current = await readPublicSettings();
          await db.put('kv', {
            key: PUBLIC_SETTINGS_KEY,
            value: { ...current, statAxisMax: action.payload.statAxisMax },
          });
          return;
        }
        case 'stats.create': {
          const existing = await db.getAll('stats_library');
          const lower = action.payload.name.toLowerCase();
          if (existing.some((item) => item.name.toLowerCase() === lower)) {
            throw new Error('A stat with this name already exists');
          }
          await db.put('stats_library', {
            id: action.payload.id ?? crypto.randomUUID(),
            name: action.payload.name,
            description: action.payload.description,
          });
          return;
        }
        case 'stats.update': {
          const existing = await db.getAll('stats_library');
          const lower = action.payload.name.toLowerCase();
          if (
            existing.some(
              (item) => item.id !== action.payload.id && item.name.toLowerCase() === lower,
            )
          ) {
            throw new Error('A stat with this name already exists');
          }
          await db.put('stats_library', {
            id: action.payload.id,
            name: action.payload.name,
            description: action.payload.description,
          });
          return;
        }
        case 'stats.delete': {
          await db.delete('stats_library', action.payload.id);
          return;
        }
        case 'statSets.upsert': {
          const id = action.payload.id ?? crypto.randomUUID();
          await db.put('stat_sets', {
            id,
            name: action.payload.name,
            statIds: action.payload.statIds,
            scaleMin: action.payload.scaleMin,
            scaleMax: action.payload.scaleMax,
          });
          return;
        }
        case 'statSets.delete': {
          await db.delete('stat_sets', action.payload.id);
          return;
        }
        case 'statsLab.savePublished': {
          await db.put('kv', {
            key: PUBLISHED_STATS_LAB_KEY,
            value: action.payload,
          });
          return;
        }
        case 'members.create': {
          const id = action.payload.id ?? crypto.randomUUID();
          const existing = await db.getAll('members');
          if (
            existing.some(
              (m) => m.robloxUsername.toLowerCase() === action.payload.robloxUsername.toLowerCase(),
            )
          ) {
            throw new Error('A member with this Roblox username already exists');
          }
          await db.put('members', {
            id,
            displayName: action.payload.displayName,
            robloxUsername: action.payload.robloxUsername,
            status: action.payload.status,
            joinDate: action.payload.joinDate,
            tags: action.payload.tags,
            deletedAt: null,
            roleIds: action.payload.roleIds,
          });
          await db.put('member_private', {
            memberId: id,
            discordTag: action.payload.discordTag,
            notes: action.payload.notes,
          });
          return;
        }
        case 'members.update': {
          const current = await db.get('members', action.payload.id);
          if (!current) throw new Error('Member not found');
          await db.put('members', {
            ...current,
            displayName: action.payload.displayName,
            robloxUsername: action.payload.robloxUsername,
            status: action.payload.status,
            joinDate: action.payload.joinDate,
            tags: action.payload.tags,
            roleIds: action.payload.roleIds,
          });
          await db.put('member_private', {
            memberId: action.payload.id,
            discordTag: action.payload.discordTag,
            notes: action.payload.notes,
          });
          return;
        }
        case 'members.softDelete': {
          const current = await db.get('members', action.payload.id);
          if (!current) return;
          await db.put('members', { ...current, deletedAt: new Date().toISOString() });
          return;
        }
        case 'members.restore': {
          const current = await db.get('members', action.payload.id);
          if (!current) return;
          await db.put('members', { ...current, deletedAt: null });
          return;
        }
        case 'members.bulkStatus': {
          const tx = db.transaction('members', 'readwrite');
          for (const memberId of action.payload.memberIds) {
            const current = await tx.store.get(memberId);
            if (current) {
              await tx.store.put({ ...current, status: action.payload.status });
            }
          }
          await tx.done;
          return;
        }
        case 'members.bulkRole': {
          const tx = db.transaction('members', 'readwrite');
          for (const memberId of action.payload.memberIds) {
            const current = await tx.store.get(memberId);
            if (!current) continue;
            const roleSet = new Set(current.roleIds);
            if (action.payload.operation === 'add') {
              roleSet.add(action.payload.roleId);
            } else {
              roleSet.delete(action.payload.roleId);
            }
            await tx.store.put({ ...current, roleIds: [...roleSet] });
          }
          await tx.done;
          return;
        }
        case 'memberStats.saveBatch': {
          const tx = db.transaction('member_stats', 'readwrite');
          for (const entry of action.payload.entries) {
            await tx.store.put({
              key: `${action.payload.memberId}:${entry.statId}`,
              entry: {
                memberId: action.payload.memberId,
                statId: entry.statId,
                value: entry.value,
              },
            });
          }
          await tx.done;
          return;
        }
        case 'roles.create': {
          const existing = await db.getAll('roles');
          if (existing.some((r) => r.name.toLowerCase() === action.payload.name.toLowerCase())) {
            throw new Error('A role with this name already exists');
          }
          const maxPos = existing.reduce((max, r) => Math.max(max, r.position), -1);
          await db.put('roles', {
            id: action.payload.id ?? crypto.randomUUID(),
            name: action.payload.name,
            color: action.payload.color,
            icon: action.payload.icon,
            position: maxPos + 1,
            permissions: action.payload.permissions,
          });
          return;
        }
        case 'roles.update': {
          const current = await db.get('roles', action.payload.id);
          if (!current) throw new Error('Role not found');
          await db.put('roles', {
            ...current,
            name: action.payload.name,
            color: action.payload.color,
            icon: action.payload.icon,
            permissions: action.payload.permissions,
          });
          return;
        }
        case 'roles.reorder': {
          const tx = db.transaction('roles', 'readwrite');
          for (let index = 0; index < action.payload.roleIds.length; index += 1) {
            const roleId = action.payload.roleIds[index];
            if (!roleId) continue;
            const role = await tx.store.get(roleId);
            if (role) await tx.store.put({ ...role, position: index });
          }
          await tx.done;
          return;
        }
        case 'roles.delete': {
          const members = await db.getAll('members');
          const tx = db.transaction(['members', 'roles'], 'readwrite');
          for (const member of members) {
            if (!member.roleIds.includes(action.payload.id)) continue;
            const nextIds = member.roleIds.filter((id) => id !== action.payload.id);
            if (
              action.payload.reassignToRoleId &&
              !nextIds.includes(action.payload.reassignToRoleId)
            ) {
              nextIds.push(action.payload.reassignToRoleId);
            }
            await tx.objectStore('members').put({ ...member, roleIds: nextIds });
          }
          await tx.objectStore('roles').delete(action.payload.id);
          await tx.done;
          return;
        }
        case 'resultFields.upsert': {
          await db.put('result_fields', {
            id: action.payload.id ?? crypto.randomUUID(),
            name: action.payload.name,
            fieldType: action.payload.fieldType,
            unit: action.payload.unit,
            minValue: action.payload.minValue,
            targetValue: action.payload.targetValue,
            maxValue: action.payload.maxValue,
            direction: action.payload.direction,
            weight: action.payload.weight,
            active: action.payload.active,
            periodScope: action.payload.periodScope,
            options: action.payload.options,
          });
          return;
        }
        case 'resultFields.delete': {
          await db.delete('result_fields', action.payload.id);
          return;
        }
        case 'results.saveBatch': {
          const tx = db.transaction('results', 'readwrite');
          for (const entry of action.payload.entries) {
            const key = `${action.payload.memberId}:${entry.fieldId}:${action.payload.periodKey}`;
            if (entry.valueNumeric === null && entry.valueText === null) {
              await tx.store.delete(key);
            } else {
              await tx.store.put({
                key,
                entry: {
                  memberId: action.payload.memberId,
                  fieldId: entry.fieldId,
                  periodKey: action.payload.periodKey,
                  periodStart: action.payload.periodStart,
                  periodEnd: action.payload.periodEnd,
                  valueNumeric: entry.valueNumeric,
                  valueText: entry.valueText,
                },
              });
            }
          }
          await tx.done;
          return;
        }
        case 'gradeConfig.update': {
          await db.put('kv', { key: GRADE_BANDS_KEY, value: action.payload.bands });
          return;
        }
        case 'wars.upsert': {
          const warId = action.payload.id ?? crypto.randomUUID();
          await db.put('wars', {
            id: warId,
            opponent: action.payload.opponent,
            warDate: action.payload.warDate,
            warType: action.payload.warType,
            result: action.payload.result,
            score: action.payload.score,
            screenshotUrls: action.payload.screenshotUrls,
            participants: action.payload.participants,
          });
          if (action.payload.syncResultPeriodKey) {
            await syncWarCountsLocal(db, action.payload.syncResultPeriodKey);
          }
          return;
        }
        case 'wars.delete': {
          await db.delete('wars', action.payload.id);
          return;
        }
        case 'achievements.upsert': {
          await db.put('achievements', {
            id: action.payload.id ?? crypto.randomUUID(),
            slug: action.payload.slug,
            name: action.payload.name,
            description: action.payload.description,
            rule: action.payload.rule,
            badgeVariant: action.payload.badgeVariant,
          });
          return;
        }
        case 'achievements.delete': {
          await db.delete('achievements', action.payload.id);
          return;
        }
        case 'achievements.awardBatch': {
          const tx = db.transaction('member_achievements', 'readwrite');
          for (const award of action.payload.awards) {
            const key = `${award.memberId}:${award.achievementId}`;
            const existing = await tx.store.get(key);
            if (!existing) {
              await tx.store.put({
                key,
                entry: {
                  id: crypto.randomUUID(),
                  memberId: award.memberId,
                  achievementId: award.achievementId,
                  awardedAt: new Date().toISOString(),
                  revokedAt: null,
                },
              });
            }
          }
          await tx.done;
          return;
        }
        case 'achievements.setRevoked': {
          const key = `${action.payload.memberId}:${action.payload.achievementId}`;
          const existing = await db.get('member_achievements', key);
          if (!existing) return;
          await db.put('member_achievements', {
            key,
            entry: {
              ...existing.entry,
              revokedAt: action.payload.revoked ? new Date().toISOString() : null,
            },
          });
          return;
        }
        case 'backup.restore': {
          const data = action.payload.data;
          const writableStores = STORE_NAMES.filter(
            (name) => name !== 'kv' && name !== 'login_attempts' && name !== 'audit_log',
          );
          const tx = db.transaction(['kv', ...writableStores], 'readwrite');
          for (const storeName of writableStores) {
            await tx.objectStore(storeName).clear();
          }

          await tx.objectStore('kv').put({ key: PUBLIC_SETTINGS_KEY, value: data.settings });
          if (data.publishedStatsLab) {
            await tx
              .objectStore('kv')
              .put({ key: PUBLISHED_STATS_LAB_KEY, value: data.publishedStatsLab });
          } else {
            await tx.objectStore('kv').delete(PUBLISHED_STATS_LAB_KEY);
          }
          await tx.objectStore('kv').put({ key: GRADE_BANDS_KEY, value: data.gradeBands });
          await tx.objectStore('kv').put({ key: SEEDED_FLAG_KEY, value: true });

          for (const item of data.stats) await tx.objectStore('stats_library').put(item);
          for (const set of data.statSets) await tx.objectStore('stat_sets').put(set);
          for (const role of data.roles) await tx.objectStore('roles').put(role);
          for (const member of data.members) await tx.objectStore('members').put(member);
          for (const priv of data.memberPrivate) {
            await tx.objectStore('member_private').put(priv);
          }
          for (const ms of data.memberStats) {
            await tx.objectStore('member_stats').put({
              key: `${ms.memberId}:${ms.statId}`,
              entry: ms,
            });
          }
          for (const rf of data.resultFields) await tx.objectStore('result_fields').put(rf);
          for (const res of data.results) {
            await tx.objectStore('results').put({
              key: `${res.memberId}:${res.fieldId}:${res.periodKey}`,
              entry: res,
            });
          }
          for (const war of data.wars) await tx.objectStore('wars').put(war);
          for (const ach of data.achievements) await tx.objectStore('achievements').put(ach);
          for (const ma of data.memberAchievements) {
            await tx.objectStore('member_achievements').put({
              key: `${ma.memberId}:${ma.achievementId}`,
              entry: ma,
            });
          }
          await tx.done;
          return;
        }
      }
    },
  };

  return { authStore, adminStore, readPublicSettings, readStatsLabData, readPanelData };
}
