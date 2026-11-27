import { z } from 'zod';
import {
  achievementBadgeVariantSchema,
  achievementRuleSchema,
  achievementSchema,
  DEFAULT_GRADE_BANDS,
  DEFAULT_PUBLIC_SETTINGS,
  dropdownOptionSchema,
  gradeBandSchema,
  memberAchievementSchema,
  memberPrivateSchema,
  memberSchema,
  memberStatEntrySchema,
  periodScopeSchema,
  publicSettingsSchema,
  publishedStatsLabSchema,
  resultDirectionSchema,
  resultEntrySchema,
  resultFieldSchema,
  resultFieldTypeSchema,
  roleSchema,
  statItemSchema,
  statSetSchema,
  visitorVisibilitySchema,
  warSchema,
  type Achievement,
  type GradeBand,
  type Member,
  type MemberAchievement,
  type MemberPrivate,
  type MemberStatEntry,
  type PanelDataSnapshot,
  type PublicSettings,
  type PublishedStatsLab,
  type ResultEntry,
  type ResultField,
  type Role,
  type StatItem,
  type StatSet,
  type War,
} from './contracts.ts';

const dbSettingsRowSchema = z.object({ key: z.string(), value: z.unknown() });

const dbRoleRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  color: z.string(),
  icon: z.string(),
  position: z.coerce.number(),
  permissions: z.array(z.string()).default([]),
});

const dbMemberRowSchema = z.object({
  id: z.string().uuid(),
  display_name: z.string(),
  roblox_username: z.string(),
  status: z.string(),
  join_date: z.string(),
  tags: z.array(z.string()).default([]),
  deleted_at: z.string().nullable().default(null),
});

const dbMemberRoleRowSchema = z.object({
  member_id: z.string().uuid(),
  role_id: z.string().uuid(),
});

const dbMemberPrivateRowSchema = z.object({
  member_id: z.string().uuid(),
  discord_tag: z.string().nullable().default(null),
  notes: z.string().default(''),
});

const dbStatRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string().default(''),
});

const dbStatSetRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  stat_ids: z.array(z.string().uuid()).default([]),
  scale_min: z.coerce.number(),
  scale_max: z.coerce.number(),
});

const dbMemberStatRowSchema = z.object({
  member_id: z.string().uuid(),
  stat_id: z.string().uuid(),
  value: z.coerce.number(),
});

const dbResultFieldRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  field_type: resultFieldTypeSchema,
  unit: z.string().default(''),
  min_value: z.coerce.number(),
  target_value: z.coerce.number(),
  max_value: z.coerce.number(),
  direction: resultDirectionSchema,
  weight: z.coerce.number(),
  active: z.boolean(),
  period_scope: periodScopeSchema,
  options: z.array(dropdownOptionSchema).default([]),
});

const dbResultRowSchema = z.object({
  member_id: z.string().uuid(),
  field_id: z.string().uuid(),
  period_key: z.string(),
  period_start: z.string().nullable().default(null),
  period_end: z.string().nullable().default(null),
  value_numeric: z.union([z.coerce.number(), z.null()]).optional().default(null),
  value_text: z.string().nullable().default(null),
});

const dbGradeConfigRowSchema = z.object({
  name: z.string(),
  bands: z.array(gradeBandSchema),
});

const dbWarRowSchema = z.object({
  id: z.string().uuid(),
  opponent: z.string(),
  war_date: z.string(),
  war_type: z.string(),
  result: z.string(),
  score: z.string().default(''),
  screenshot_urls: z.array(z.string()).default([]),
});

const dbWarParticipantRowSchema = z.object({
  war_id: z.string().uuid(),
  member_id: z.string().uuid(),
  note: z.string().default(''),
});

const dbAchievementRowSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string().default(''),
  rule: achievementRuleSchema,
  badge_variant: achievementBadgeVariantSchema,
});

const dbMemberAchievementRowSchema = z.object({
  id: z.string().uuid(),
  member_id: z.string().uuid(),
  achievement_id: z.string().uuid(),
  awarded_at: z.string(),
  revoked_at: z.string().nullable().default(null),
});

export interface RawSnapshotTables {
  settingsRows: unknown;
  roleRows: unknown;
  memberRows: unknown;
  memberRoleRows: unknown;
  memberPrivateRows: unknown;
  statRows: unknown;
  statSetRows: unknown;
  memberStatRows: unknown;
  resultFieldRows: unknown;
  resultRows: unknown;
  gradeConfigRows: unknown;
  warRows: unknown;
  warParticipantRows: unknown;
  achievementRows: unknown;
  memberAchievementRows: unknown;
}

export function mergePublicSettingsRows(
  rows: ReadonlyArray<{ key: string; value: unknown }>,
): PublicSettings {
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const rawVisibility = byKey.get('visitor_visibility');
  const visibility = visitorVisibilitySchema.safeParse({
    ...DEFAULT_PUBLIC_SETTINGS.visitorVisibility,
    ...(typeof rawVisibility === 'object' && rawVisibility !== null
      ? (rawVisibility as Record<string, unknown>)
      : {}),
  });
  const merged = publicSettingsSchema.safeParse({
    visitorVisibility: visibility.success
      ? visibility.data
      : DEFAULT_PUBLIC_SETTINGS.visitorVisibility,
    statAxisMax: byKey.get('stat_axis_max') ?? DEFAULT_PUBLIC_SETTINGS.statAxisMax,
  });
  return merged.success ? merged.data : DEFAULT_PUBLIC_SETTINGS;
}

export function parsePublishedStatsLab(
  rows: ReadonlyArray<{ key: string; value: unknown }>,
): PublishedStatsLab | null {
  const row = rows.find((item) => item.key === 'stats_lab_published');
  const parsed = publishedStatsLabSchema.safeParse(row?.value);
  return parsed.success ? parsed.data : null;
}

function parseList<TInput, TOut>(
  raw: unknown,
  rowSchema: z.ZodType<TInput>,
  transform: (row: TInput) => z.ZodType<TOut>['_output'] | null,
): TOut[] {
  const rows = z.array(rowSchema).safeParse(raw);
  if (!rows.success) return [];
  const results: TOut[] = [];
  for (const row of rows.data) {
    const item = transform(row);
    if (item !== null) results.push(item);
  }
  return results;
}

export function assemblePanelSnapshot(raw: RawSnapshotTables): PanelDataSnapshot {
  const rawSettings = z.array(dbSettingsRowSchema).safeParse(raw.settingsRows);
  const settingsRows = rawSettings.success ? rawSettings.data : [];
  const settings = mergePublicSettingsRows(settingsRows);
  const publishedStatsLab = parsePublishedStatsLab(settingsRows);

  const roles = parseList<z.infer<typeof dbRoleRowSchema>, Role>(
    raw.roleRows,
    dbRoleRowSchema,
    (row) => {
      const parsed = roleSchema.safeParse({
        id: row.id,
        name: row.name,
        color: row.color,
        icon: row.icon,
        position: row.position,
        permissions: row.permissions,
      });
      return parsed.success ? parsed.data : null;
    },
  ).sort((a, b) => a.position - b.position);

  const rawMemberRoles = z.array(dbMemberRoleRowSchema).safeParse(raw.memberRoleRows);
  const roleMap = new Map<string, string[]>();
  if (rawMemberRoles.success) {
    for (const pair of rawMemberRoles.data) {
      const list = roleMap.get(pair.member_id) ?? [];
      list.push(pair.role_id);
      roleMap.set(pair.member_id, list);
    }
  }

  const members = parseList<z.infer<typeof dbMemberRowSchema>, Member>(
    raw.memberRows,
    dbMemberRowSchema,
    (row) => {
      const parsed = memberSchema.safeParse({
        id: row.id,
        displayName: row.display_name,
        robloxUsername: row.roblox_username,
        status: row.status,
        joinDate: row.join_date.slice(0, 10),
        tags: row.tags,
        deletedAt: row.deleted_at,
        roleIds: roleMap.get(row.id) ?? [],
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const memberPrivate = parseList<z.infer<typeof dbMemberPrivateRowSchema>, MemberPrivate>(
    raw.memberPrivateRows,
    dbMemberPrivateRowSchema,
    (row) => {
      const parsed = memberPrivateSchema.safeParse({
        memberId: row.member_id,
        discordTag: row.discord_tag,
        notes: row.notes,
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const stats = parseList<z.infer<typeof dbStatRowSchema>, StatItem>(
    raw.statRows,
    dbStatRowSchema,
    (row) => {
      const parsed = statItemSchema.safeParse(row);
      return parsed.success ? parsed.data : null;
    },
  );

  const statSets = parseList<z.infer<typeof dbStatSetRowSchema>, StatSet>(
    raw.statSetRows,
    dbStatSetRowSchema,
    (row) => {
      const parsed = statSetSchema.safeParse({
        id: row.id,
        name: row.name,
        statIds: row.stat_ids,
        scaleMin: row.scale_min,
        scaleMax: row.scale_max,
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const memberStats = parseList<z.infer<typeof dbMemberStatRowSchema>, MemberStatEntry>(
    raw.memberStatRows,
    dbMemberStatRowSchema,
    (row) => {
      const parsed = memberStatEntrySchema.safeParse({
        memberId: row.member_id,
        statId: row.stat_id,
        value: row.value,
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const resultFields = parseList<z.infer<typeof dbResultFieldRowSchema>, ResultField>(
    raw.resultFieldRows,
    dbResultFieldRowSchema,
    (row) => {
      const parsed = resultFieldSchema.safeParse({
        id: row.id,
        name: row.name,
        fieldType: row.field_type,
        unit: row.unit,
        minValue: row.min_value,
        targetValue: row.target_value,
        maxValue: row.max_value,
        direction: row.direction,
        weight: row.weight,
        active: row.active,
        periodScope: row.period_scope,
        options: row.options,
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const results = parseList<z.infer<typeof dbResultRowSchema>, ResultEntry>(
    raw.resultRows,
    dbResultRowSchema,
    (row) => {
      const parsed = resultEntrySchema.safeParse({
        memberId: row.member_id,
        fieldId: row.field_id,
        periodKey: row.period_key,
        periodStart: row.period_start,
        periodEnd: row.period_end,
        valueNumeric: row.value_numeric,
        valueText: row.value_text,
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const parsedGradeConfigs = z.array(dbGradeConfigRowSchema).safeParse(raw.gradeConfigRows);
  const firstGradeConfig = parsedGradeConfigs.success ? parsedGradeConfigs.data[0] : undefined;
  const gradeBands: GradeBand[] =
    firstGradeConfig && firstGradeConfig.bands.length >= 5
      ? firstGradeConfig.bands
      : [...DEFAULT_GRADE_BANDS];

  const rawWarParticipants = z.array(dbWarParticipantRowSchema).safeParse(raw.warParticipantRows);
  const participantsByWar = new Map<string, Array<{ memberId: string; note: string }>>();
  if (rawWarParticipants.success) {
    for (const part of rawWarParticipants.data) {
      const list = participantsByWar.get(part.war_id) ?? [];
      list.push({ memberId: part.member_id, note: part.note });
      participantsByWar.set(part.war_id, list);
    }
  }

  const wars = parseList<z.infer<typeof dbWarRowSchema>, War>(
    raw.warRows,
    dbWarRowSchema,
    (row) => {
      const parsed = warSchema.safeParse({
        id: row.id,
        opponent: row.opponent,
        warDate: row.war_date.slice(0, 10),
        warType: row.war_type,
        result: row.result,
        score: row.score,
        screenshotUrls: row.screenshot_urls,
        participants: participantsByWar.get(row.id) ?? [],
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const achievements = parseList<z.infer<typeof dbAchievementRowSchema>, Achievement>(
    raw.achievementRows,
    dbAchievementRowSchema,
    (row) => {
      const parsed = achievementSchema.safeParse({
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
        rule: row.rule,
        badgeVariant: row.badge_variant,
      });
      return parsed.success ? parsed.data : null;
    },
  );

  const memberAchievements = parseList<
    z.infer<typeof dbMemberAchievementRowSchema>,
    MemberAchievement
  >(raw.memberAchievementRows, dbMemberAchievementRowSchema, (row) => {
    const parsed = memberAchievementSchema.safeParse({
      id: row.id,
      memberId: row.member_id,
      achievementId: row.achievement_id,
      awardedAt: row.awarded_at,
      revokedAt: row.revoked_at,
    });
    return parsed.success ? parsed.data : null;
  });

  return {
    settings,
    publishedStatsLab,
    stats,
    statSets,
    roles,
    members,
    memberPrivate,
    memberStats,
    resultFields,
    results,
    gradeBands,
    wars,
    achievements,
    memberAchievements,
  };
}

export function filterSnapshotForVisitor(snapshot: PanelDataSnapshot): PanelDataSnapshot {
  const vis = snapshot.settings.visitorVisibility;
  return {
    settings: snapshot.settings,
    publishedStatsLab: vis.stats ? snapshot.publishedStatsLab : null,
    stats: vis.stats ? snapshot.stats : [],
    statSets: vis.stats ? snapshot.statSets : [],
    roles: vis.roster ? snapshot.roles : [],
    members: vis.roster ? snapshot.members.filter((m) => m.deletedAt === null) : [],
    memberPrivate: [],
    memberStats: vis.stats ? snapshot.memberStats : [],
    resultFields: vis.results ? snapshot.resultFields : [],
    results: vis.results ? snapshot.results : [],
    gradeBands: vis.results ? snapshot.gradeBands : [...DEFAULT_GRADE_BANDS],
    wars: vis.wars ? snapshot.wars : [],
    achievements: vis.achievements ? snapshot.achievements : [],
    memberAchievements: vis.achievements ? snapshot.memberAchievements : [],
  };
}
