import { z } from 'zod';

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 200;
export const PASSWORD_CHANGE_COOLDOWN_SECONDS = 3 * 24 * 60 * 60;
export const SESSION_TTL_SECONDS = 8 * 60 * 60;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 32;
export const LOGIN_FAILURE_LIMIT = 5;
export const LOGIN_WINDOW_SECONDS = 15 * 60;

export const STAT_MIN_AXES = 3;
export const STAT_DEFAULT_MAX_AXES = 8;
export const STAT_ABSOLUTE_MAX_AXES = 10;
export const STAT_AXIS_MAX_LIMIT = STAT_ABSOLUTE_MAX_AXES;
export const DEFAULT_STAT_AXIS_MAX = STAT_DEFAULT_MAX_AXES;
export const MAX_COMPARISON_SERIES = 3;

export const permissionSchema = z.enum([
  'edit_members',
  'edit_stats',
  'edit_results',
  'manage_roles',
  'manage_quizzes',
  'view_logs',
]);
export type Permission = z.infer<typeof permissionSchema>;
export const ALL_PERMISSIONS: readonly Permission[] = permissionSchema.options;

export const tierSchema = z.enum(['admin', 'member']);
export type Tier = z.infer<typeof tierSchema>;

export const displayNameSchema = z
  .string()
  .trim()
  .min(DISPLAY_NAME_MIN_LENGTH, `Display name needs at least ${DISPLAY_NAME_MIN_LENGTH} characters`)
  .max(
    DISPLAY_NAME_MAX_LENGTH,
    `Display name can have at most ${DISPLAY_NAME_MAX_LENGTH} characters`,
  )
  .regex(/^[\p{L}\p{N} _.'-]+$/u, "Display name can only use letters, numbers, spaces and _ . ' -");

const secretInputSchema = z.string().min(1, 'Required').max(PASSWORD_MAX_LENGTH);

export const loginRequestSchema = z.object({
  displayName: displayNameSchema,
  password: secretInputSchema,
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `New password needs at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(PASSWORD_MAX_LENGTH, `New password can have at most ${PASSWORD_MAX_LENGTH} characters`);

export const changePasswordRequestSchema = z.object({
  currentPassword: secretInputSchema,
  newPassword: newPasswordSchema,
});
export type ChangePasswordRequest = z.infer<typeof changePasswordRequestSchema>;

export const sessionClaimsSchema = z.object({
  sub: displayNameSchema,
  tier: tierSchema,
  perms: z.array(permissionSchema),
  mustChangePassword: z.boolean(),
  viaMasterKey: z.boolean(),
  exp: z.number().int().positive(),
});
export type SessionClaims = z.infer<typeof sessionClaimsSchema>;

export const sessionSchema = z.object({
  token: z.string().min(1),
  claims: sessionClaimsSchema,
});
export type Session = z.infer<typeof sessionSchema>;

export const apiErrorCodeSchema = z.enum([
  'invalid_credentials',
  'rate_limited',
  'invalid_request',
  'unauthorized',
  'forbidden',
  'password_change_required',
  'password_change_cooldown',
  'weak_password',
  'server_error',
]);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string(),
    retryAfterSeconds: z.number().int().positive().optional(),
  }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const visitorVisibilitySchema = z.object({
  roster: z.boolean(),
  stats: z.boolean(),
  leaderboard: z.boolean(),
  results: z.boolean(),
  wars: z.boolean(),
  achievements: z.boolean(),
  discordTags: z.boolean(),
  notes: z.boolean(),
});
export type VisitorVisibility = z.infer<typeof visitorVisibilitySchema>;

export const DEFAULT_VISITOR_VISIBILITY: VisitorVisibility = {
  roster: true,
  stats: true,
  leaderboard: true,
  results: false,
  wars: false,
  achievements: false,
  discordTags: false,
  notes: false,
};

export const publicSettingsSchema = z.object({
  visitorVisibility: visitorVisibilitySchema,
  statAxisMax: z.number().int().min(STAT_MIN_AXES).max(STAT_AXIS_MAX_LIMIT),
});
export type PublicSettings = z.infer<typeof publicSettingsSchema>;

export const DEFAULT_PUBLIC_SETTINGS: PublicSettings = {
  visitorVisibility: DEFAULT_VISITOR_VISIBILITY,
  statAxisMax: DEFAULT_STAT_AXIS_MAX,
};

export const statNameSchema = z
  .string()
  .trim()
  .min(1, 'Stat name is required')
  .max(20, 'Stat name can have at most 20 characters')
  .regex(/^[^<>`"\\]+$/, 'Stat name cannot contain markup or quote characters');

export const statDescriptionSchema = z
  .string()
  .trim()
  .max(200, 'Description can have at most 200 characters')
  .regex(/^[^<>]*$/, 'Description cannot contain < or >');

export const statSetNameSchema = z
  .string()
  .trim()
  .min(1, 'Set name is required')
  .max(40, 'Set name can have at most 40 characters')
  .regex(/^[^<>`"\\]+$/, 'Set name cannot contain markup or quote characters');

export const playerNameSchema = z
  .string()
  .trim()
  .min(1, 'Player label is required')
  .max(32, 'Player label can have at most 32 characters')
  .regex(/^[^<>`"\\]+$/, 'Player label cannot contain markup or quote characters');

export const statItemSchema = z.object({
  id: z.string().uuid(),
  name: statNameSchema,
  description: statDescriptionSchema,
});
export type StatItem = z.infer<typeof statItemSchema>;

export const statSetSchema = z
  .object({
    id: z.string().uuid(),
    name: statSetNameSchema,
    statIds: z.array(z.string().uuid()).min(STAT_MIN_AXES).max(STAT_ABSOLUTE_MAX_AXES),
    scaleMin: z.number().finite(),
    scaleMax: z.number().finite(),
  })
  .refine((data) => data.scaleMax > data.scaleMin, {
    message: 'Scale maximum must be greater than minimum',
    path: ['scaleMax'],
  });
export type StatSet = z.infer<typeof statSetSchema>;

export const chartTypeSchema = z.enum([
  'radar',
  'polar',
  'horizontal-bars',
  'column-bars',
  'hex-card',
]);
export type ChartType = z.infer<typeof chartTypeSchema>;

export const publishedStatsLabSchema = z
  .object({
    activeSetId: z.string().uuid().nullable(),
    selectedStatIds: z.array(z.string().uuid()).min(STAT_MIN_AXES).max(STAT_ABSOLUTE_MAX_AXES),
    scaleMin: z.number().finite(),
    scaleMax: z.number().finite(),
    values: z.record(z.string().uuid(), z.number().finite()),
    playerName: playerNameSchema,
  })
  .refine((data) => data.scaleMax > data.scaleMin, {
    message: 'Scale maximum must be greater than minimum',
    path: ['scaleMax'],
  });
export type PublishedStatsLab = z.infer<typeof publishedStatsLabSchema>;

export const memberStatusSchema = z.enum(['Trial', 'Active', 'Inactive', 'Retired']);
export type MemberStatus = z.infer<typeof memberStatusSchema>;

export const robloxUsernameSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9_]{3,20}$/,
    'Roblox username must be 3 to 20 letters, numbers, or underscores',
  );

export const memberDisplayNameSchema = z
  .string()
  .trim()
  .min(1, 'Display name is required')
  .max(40, 'Display name can have at most 40 characters')
  .regex(/^[^<>`"\\]+$/, 'Display name cannot contain markup or quote characters');

export const memberTagSchema = z
  .string()
  .trim()
  .min(1, 'Tag cannot be empty')
  .max(24, 'Tag can have at most 24 characters')
  .regex(/^[^<>`"\\,]+$/, 'Tag cannot contain markup, quotes, or commas');

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format');

export const discordTagSchema = z
  .string()
  .trim()
  .max(64, 'Discord tag can have at most 64 characters')
  .regex(/^[^<>]*$/, 'Discord tag cannot contain < or >');

export const privateNotesSchema = z
  .string()
  .trim()
  .max(4000, 'Notes can have at most 4000 characters')
  .regex(/^[^<>]*$/, 'Notes cannot contain < or >');

export const memberSchema = z.object({
  id: z.string().uuid(),
  displayName: memberDisplayNameSchema,
  robloxUsername: robloxUsernameSchema,
  status: memberStatusSchema,
  joinDate: isoDateSchema,
  tags: z.array(memberTagSchema).max(20),
  deletedAt: z.string().nullable(),
  roleIds: z.array(z.string().uuid()),
});
export type Member = z.infer<typeof memberSchema>;

export const memberPrivateSchema = z.object({
  memberId: z.string().uuid(),
  discordTag: discordTagSchema.nullable(),
  notes: privateNotesSchema,
});
export type MemberPrivate = z.infer<typeof memberPrivateSchema>;

export const roleColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code like #E3151A');

export const ROLE_ICON_NAMES = [
  'crown',
  'swords',
  'shield',
  'flame',
  'user',
  'sparkles',
  'star',
  'skull',
  'target',
  'zap',
] as const;

export const roleIconSchema = z.enum(ROLE_ICON_NAMES);
export type RoleIconName = z.infer<typeof roleIconSchema>;

export const roleNameSchema = z
  .string()
  .trim()
  .min(1, 'Role name is required')
  .max(32, 'Role name can have at most 32 characters')
  .regex(/^[^<>`"\\]+$/, 'Role name cannot contain markup or quote characters');

export const roleSchema = z.object({
  id: z.string().uuid(),
  name: roleNameSchema,
  color: roleColorSchema,
  icon: roleIconSchema,
  position: z.number().int().min(0),
  permissions: z.array(permissionSchema),
});
export type Role = z.infer<typeof roleSchema>;

export const memberStatEntrySchema = z.object({
  memberId: z.string().uuid(),
  statId: z.string().uuid(),
  value: z.number().finite(),
});
export type MemberStatEntry = z.infer<typeof memberStatEntrySchema>;

export const resultFieldTypeSchema = z.enum([
  'number',
  'rating',
  'duration',
  'boolean',
  'dropdown',
]);
export type ResultFieldType = z.infer<typeof resultFieldTypeSchema>;

export const resultDirectionSchema = z.enum(['higher_better', 'lower_better']);
export type ResultDirection = z.infer<typeof resultDirectionSchema>;

export const periodScopeSchema = z.enum(['weekly', 'monthly', 'season', 'custom']);
export type PeriodScope = z.infer<typeof periodScopeSchema>;

export const periodKeySchema = z
  .string()
  .trim()
  .min(1, 'Period key is required')
  .max(40, 'Period key can have at most 40 characters')
  .regex(/^[A-Za-z0-9_.\- ]+$/, 'Period key can only use letters, numbers, spaces, _, ., and -');

export const resultFieldNameSchema = z
  .string()
  .trim()
  .min(1, 'Field name is required')
  .max(60, 'Field name can have at most 60 characters')
  .regex(/^[^<>`"\\]+$/, 'Field name cannot contain markup or quote characters');

export const resultUnitSchema = z
  .string()
  .trim()
  .max(24, 'Unit can have at most 24 characters')
  .regex(/^[^<>]*$/, 'Unit cannot contain < or >');

export const dropdownOptionSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Option label is required')
    .max(40, 'Option label can have at most 40 characters')
    .regex(/^[^<>`"\\]+$/, 'Option label cannot contain markup or quotes'),
  points: z.number().finite().min(0).max(1000),
});
export type DropdownOption = z.infer<typeof dropdownOptionSchema>;

export const resultFieldSchema = z
  .object({
    id: z.string().uuid(),
    name: resultFieldNameSchema,
    fieldType: resultFieldTypeSchema,
    unit: resultUnitSchema,
    minValue: z.number().finite(),
    targetValue: z.number().finite(),
    maxValue: z.number().finite(),
    direction: resultDirectionSchema,
    weight: z.number().finite().min(0).max(100),
    active: z.boolean(),
    periodScope: periodScopeSchema,
    options: z.array(dropdownOptionSchema).max(20),
  })
  .refine((data) => data.maxValue >= data.minValue, {
    message: 'Maximum value must be greater than or equal to minimum value',
    path: ['maxValue'],
  });
export type ResultField = z.infer<typeof resultFieldSchema>;

export const resultEntrySchema = z.object({
  memberId: z.string().uuid(),
  fieldId: z.string().uuid(),
  periodKey: periodKeySchema,
  periodStart: isoDateSchema.nullable(),
  periodEnd: isoDateSchema.nullable(),
  valueNumeric: z.number().finite().nullable(),
  valueText: z
    .string()
    .trim()
    .max(80)
    .regex(/^[^<>]*$/)
    .nullable(),
});
export type ResultEntry = z.infer<typeof resultEntrySchema>;

export const gradeLetterSchema = z.enum(['S', 'A', 'B', 'C', 'D']);
export type GradeLetter = z.infer<typeof gradeLetterSchema>;

export const gradeBandSchema = z.object({
  grade: gradeLetterSchema,
  minScore: z.number().finite().min(0).max(100),
});
export type GradeBand = z.infer<typeof gradeBandSchema>;

export const DEFAULT_GRADE_BANDS: readonly GradeBand[] = [
  { grade: 'S', minScore: 90 },
  { grade: 'A', minScore: 75 },
  { grade: 'B', minScore: 60 },
  { grade: 'C', minScore: 40 },
  { grade: 'D', minScore: 0 },
];

export const warResultSchema = z.enum(['win', 'loss', 'draw']);
export type WarResult = z.infer<typeof warResultSchema>;

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .url('Enter a valid https:// URL')
  .max(500, 'URL can have at most 500 characters')
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }, 'Only http:// and https:// URLs are allowed');

export const warOpponentSchema = z
  .string()
  .trim()
  .min(1, 'Opponent is required')
  .max(80, 'Opponent can have at most 80 characters')
  .regex(/^[^<>`"\\]+$/, 'Opponent cannot contain markup or quote characters');

export const warTypeSchema = z
  .string()
  .trim()
  .min(1, 'War type is required')
  .max(40, 'War type can have at most 40 characters')
  .regex(/^[^<>`"\\]+$/, 'War type cannot contain markup or quote characters');

export const warScoreSchema = z
  .string()
  .trim()
  .max(40, 'Score can have at most 40 characters')
  .regex(/^[^<>]*$/, 'Score cannot contain < or >');

export const warParticipantSchema = z.object({
  memberId: z.string().uuid(),
  note: z
    .string()
    .trim()
    .max(500, 'Participant note can have at most 500 characters')
    .regex(/^[^<>]*$/, 'Note cannot contain < or >'),
});
export type WarParticipant = z.infer<typeof warParticipantSchema>;

export const warSchema = z.object({
  id: z.string().uuid(),
  opponent: warOpponentSchema,
  warDate: isoDateSchema,
  warType: warTypeSchema,
  result: warResultSchema,
  score: warScoreSchema,
  screenshotUrls: z.array(safeHttpUrlSchema).max(5),
  participants: z.array(warParticipantSchema).max(100),
});
export type War = z.infer<typeof warSchema>;

export const achievementRuleSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('wars_joined'),
    threshold: z.number().int().min(1).max(10_000),
  }),
  z.object({
    kind: z.literal('wars_won'),
    threshold: z.number().int().min(1).max(10_000),
  }),
  z.object({
    kind: z.literal('result_field'),
    fieldName: resultFieldNameSchema,
    operator: z.enum(['gte', 'lte']),
    threshold: z.number().finite(),
  }),
  z.object({
    kind: z.literal('grade_min'),
    minScore: z.number().finite().min(0).max(100),
  }),
]);
export type AchievementRule = z.infer<typeof achievementRuleSchema>;

export const achievementBadgeVariantSchema = z.enum(['gold', 'crimson', 'bone', 'ink']);
export type AchievementBadgeVariant = z.infer<typeof achievementBadgeVariantSchema>;

export const achievementSlugSchema = z
  .string()
  .trim()
  .min(2, 'Slug needs at least 2 characters')
  .max(60, 'Slug can have at most 60 characters')
  .regex(/^[a-z0-9-]+$/, 'Slug can only use lowercase letters, numbers, and hyphens');

export const achievementSchema = z.object({
  id: z.string().uuid(),
  slug: achievementSlugSchema,
  name: z
    .string()
    .trim()
    .min(1, 'Achievement name is required')
    .max(60, 'Achievement name can have at most 60 characters')
    .regex(/^[^<>`"\\]+$/, 'Name cannot contain markup or quotes'),
  description: z
    .string()
    .trim()
    .max(240, 'Description can have at most 240 characters')
    .regex(/^[^<>]*$/, 'Description cannot contain < or >'),
  rule: achievementRuleSchema,
  badgeVariant: achievementBadgeVariantSchema,
});
export type Achievement = z.infer<typeof achievementSchema>;

export const memberAchievementSchema = z.object({
  id: z.string().uuid(),
  memberId: z.string().uuid(),
  achievementId: z.string().uuid(),
  awardedAt: z.string(),
  revokedAt: z.string().nullable(),
});
export type MemberAchievement = z.infer<typeof memberAchievementSchema>;

export const auditLogRowSchema = z.object({
  id: z.string(),
  actor: z.string(),
  tier: z.enum(['admin', 'member', 'anonymous']),
  action: z.string(),
  entity: z.string(),
  entityId: z.string().nullable(),
  summary: z.record(z.string(), z.unknown()),
  viaMasterKey: z.boolean(),
  createdAt: z.string(),
});
export type AuditLogRow = z.infer<typeof auditLogRowSchema>;

export const auditListQuerySchema = z.object({
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
  actionPrefix: z.string().trim().max(40).optional(),
  actor: z.string().trim().max(64).optional(),
});
export type AuditListQuery = z.infer<typeof auditListQuerySchema>;

export const auditListResponseSchema = z.object({
  rows: z.array(auditLogRowSchema),
  total: z.number().int().min(0),
});
export type AuditListResponse = z.infer<typeof auditListResponseSchema>;

export const panelDataSnapshotSchema = z.object({
  settings: publicSettingsSchema,
  publishedStatsLab: publishedStatsLabSchema.nullable(),
  stats: z.array(statItemSchema),
  statSets: z.array(statSetSchema),
  roles: z.array(roleSchema),
  members: z.array(memberSchema),
  memberPrivate: z.array(memberPrivateSchema),
  memberStats: z.array(memberStatEntrySchema),
  resultFields: z.array(resultFieldSchema),
  results: z.array(resultEntrySchema),
  gradeBands: z.array(gradeBandSchema).min(1),
  wars: z.array(warSchema),
  achievements: z.array(achievementSchema),
  memberAchievements: z.array(memberAchievementSchema),
});
export type PanelDataSnapshot = z.infer<typeof panelDataSnapshotSchema>;

export const backupDataSchema = panelDataSnapshotSchema;
export type BackupData = z.infer<typeof backupDataSchema>;

export const backupPayloadSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string().min(1),
  checksum: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid SHA-256 backup checksum'),
  data: backupDataSchema,
});
export type BackupPayload = z.infer<typeof backupPayloadSchema>;

export const adminActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('session.ping') }),
  z.object({ action: z.literal('admin.readPanelData') }),
  z.object({
    action: z.literal('audit.list'),
    payload: auditListQuerySchema,
  }),
  z.object({
    action: z.literal('settings.updateVisitorVisibility'),
    payload: visitorVisibilitySchema,
  }),
  z.object({
    action: z.literal('settings.updateStatAxisMax'),
    payload: z.object({
      statAxisMax: z.number().int().min(STAT_MIN_AXES).max(STAT_ABSOLUTE_MAX_AXES),
    }),
  }),
  z.object({
    action: z.literal('stats.create'),
    payload: z.object({
      id: z.string().uuid().optional(),
      name: statNameSchema,
      description: statDescriptionSchema,
    }),
  }),
  z.object({
    action: z.literal('stats.update'),
    payload: z.object({
      id: z.string().uuid(),
      name: statNameSchema,
      description: statDescriptionSchema,
    }),
  }),
  z.object({
    action: z.literal('stats.delete'),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    action: z.literal('statSets.upsert'),
    payload: z
      .object({
        id: z.string().uuid().optional(),
        name: statSetNameSchema,
        statIds: z.array(z.string().uuid()).min(STAT_MIN_AXES).max(STAT_ABSOLUTE_MAX_AXES),
        scaleMin: z.number().finite(),
        scaleMax: z.number().finite(),
      })
      .refine((data) => data.scaleMax > data.scaleMin, {
        message: 'Scale maximum must be greater than minimum',
        path: ['scaleMax'],
      }),
  }),
  z.object({
    action: z.literal('statSets.delete'),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    action: z.literal('statsLab.savePublished'),
    payload: publishedStatsLabSchema,
  }),
  z.object({
    action: z.literal('members.create'),
    payload: z.object({
      id: z.string().uuid().optional(),
      displayName: memberDisplayNameSchema,
      robloxUsername: robloxUsernameSchema,
      status: memberStatusSchema,
      joinDate: isoDateSchema,
      tags: z.array(memberTagSchema).max(20),
      roleIds: z.array(z.string().uuid()),
      discordTag: discordTagSchema.nullable(),
      notes: privateNotesSchema,
    }),
  }),
  z.object({
    action: z.literal('members.update'),
    payload: z.object({
      id: z.string().uuid(),
      displayName: memberDisplayNameSchema,
      robloxUsername: robloxUsernameSchema,
      status: memberStatusSchema,
      joinDate: isoDateSchema,
      tags: z.array(memberTagSchema).max(20),
      roleIds: z.array(z.string().uuid()),
      discordTag: discordTagSchema.nullable(),
      notes: privateNotesSchema,
    }),
  }),
  z.object({
    action: z.literal('members.softDelete'),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    action: z.literal('members.restore'),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    action: z.literal('members.bulkStatus'),
    payload: z.object({
      memberIds: z.array(z.string().uuid()).min(1).max(1000),
      status: memberStatusSchema,
    }),
  }),
  z.object({
    action: z.literal('members.bulkRole'),
    payload: z.object({
      memberIds: z.array(z.string().uuid()).min(1).max(1000),
      roleId: z.string().uuid(),
      operation: z.enum(['add', 'remove']),
    }),
  }),
  z.object({
    action: z.literal('memberStats.saveBatch'),
    payload: z.object({
      memberId: z.string().uuid(),
      entries: z
        .array(
          z.object({
            statId: z.string().uuid(),
            value: z.number().finite(),
          }),
        )
        .max(100),
    }),
  }),
  z.object({
    action: z.literal('roles.create'),
    payload: z.object({
      id: z.string().uuid().optional(),
      name: roleNameSchema,
      color: roleColorSchema,
      icon: roleIconSchema,
      permissions: z.array(permissionSchema),
    }),
  }),
  z.object({
    action: z.literal('roles.update'),
    payload: z.object({
      id: z.string().uuid(),
      name: roleNameSchema,
      color: roleColorSchema,
      icon: roleIconSchema,
      permissions: z.array(permissionSchema),
    }),
  }),
  z.object({
    action: z.literal('roles.reorder'),
    payload: z.object({
      roleIds: z.array(z.string().uuid()).min(1).max(100),
    }),
  }),
  z.object({
    action: z.literal('roles.delete'),
    payload: z.object({
      id: z.string().uuid(),
      reassignToRoleId: z.string().uuid().nullable().optional(),
    }),
  }),
  z.object({
    action: z.literal('resultFields.upsert'),
    payload: z
      .object({
        id: z.string().uuid().optional(),
        name: resultFieldNameSchema,
        fieldType: resultFieldTypeSchema,
        unit: resultUnitSchema,
        minValue: z.number().finite(),
        targetValue: z.number().finite(),
        maxValue: z.number().finite(),
        direction: resultDirectionSchema,
        weight: z.number().finite().min(0).max(100),
        active: z.boolean(),
        periodScope: periodScopeSchema,
        options: z.array(dropdownOptionSchema).max(20),
      })
      .refine((data) => data.maxValue >= data.minValue, {
        message: 'Maximum value must be greater than or equal to minimum value',
        path: ['maxValue'],
      }),
  }),
  z.object({
    action: z.literal('resultFields.delete'),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    action: z.literal('results.saveBatch'),
    payload: z.object({
      memberId: z.string().uuid(),
      periodKey: periodKeySchema,
      periodStart: isoDateSchema.nullable(),
      periodEnd: isoDateSchema.nullable(),
      entries: z
        .array(
          z.object({
            fieldId: z.string().uuid(),
            valueNumeric: z.number().finite().nullable(),
            valueText: z
              .string()
              .trim()
              .max(80)
              .regex(/^[^<>]*$/)
              .nullable(),
          }),
        )
        .max(100),
    }),
  }),
  z.object({
    action: z.literal('gradeConfig.update'),
    payload: z.object({
      bands: z.array(gradeBandSchema).min(5).max(5),
    }),
  }),
  z.object({
    action: z.literal('wars.upsert'),
    payload: z.object({
      id: z.string().uuid().optional(),
      opponent: warOpponentSchema,
      warDate: isoDateSchema,
      warType: warTypeSchema,
      result: warResultSchema,
      score: warScoreSchema,
      screenshotUrls: z.array(safeHttpUrlSchema).max(5),
      participants: z.array(warParticipantSchema).max(100),
      syncResultPeriodKey: periodKeySchema.nullable().optional(),
    }),
  }),
  z.object({
    action: z.literal('wars.delete'),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    action: z.literal('achievements.upsert'),
    payload: z.object({
      id: z.string().uuid().optional(),
      slug: achievementSlugSchema,
      name: z
        .string()
        .trim()
        .min(1, 'Achievement name is required')
        .max(60, 'Achievement name can have at most 60 characters')
        .regex(/^[^<>`"\\]+$/, 'Name cannot contain markup or quotes'),
      description: z
        .string()
        .trim()
        .max(240, 'Description can have at most 240 characters')
        .regex(/^[^<>]*$/, 'Description cannot contain < or >'),
      rule: achievementRuleSchema,
      badgeVariant: achievementBadgeVariantSchema,
    }),
  }),
  z.object({
    action: z.literal('achievements.delete'),
    payload: z.object({
      id: z.string().uuid(),
    }),
  }),
  z.object({
    action: z.literal('achievements.awardBatch'),
    payload: z.object({
      awards: z
        .array(
          z.object({
            memberId: z.string().uuid(),
            achievementId: z.string().uuid(),
          }),
        )
        .max(200),
    }),
  }),
  z.object({
    action: z.literal('achievements.setRevoked'),
    payload: z.object({
      memberId: z.string().uuid(),
      achievementId: z.string().uuid(),
      revoked: z.boolean(),
    }),
  }),
  z.object({
    action: z.literal('backup.restore'),
    payload: z.object({
      data: backupDataSchema,
    }),
  }),
]);
export type AdminAction = z.infer<typeof adminActionSchema>;
export type AdminActionName = AdminAction['action'];
