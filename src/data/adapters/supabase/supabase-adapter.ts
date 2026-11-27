import { z } from 'zod';
import {
  auditListResponseSchema,
  panelDataSnapshotSchema,
  publishedStatsLabSchema,
  sessionSchema,
  statItemSchema,
  statSetSchema,
  type AdminAction,
  type AuditListQuery,
  type ChangePasswordRequest,
  type LoginRequest,
  type PublicSettings,
  type VisitorVisibility,
} from '@shared/contracts.ts';
import { assemblePanelSnapshot, mergePublicSettingsRows } from '@shared/panel-snapshot.ts';
import type {
  AuthPort,
  DataLayer,
  DataPort,
  PortResult,
  StatsLabSnapshot,
} from '../../ports/index.ts';
import { createFunctionsClient } from './functions-client.ts';

export interface SupabaseAdapterConfig {
  url: string;
  anonKey: string;
}

const adminAckSchema = z.object({ ok: z.literal(true) });
const panelDataResponseSchema = z.object({ ok: z.literal(true), data: panelDataSnapshotSchema });
const auditListEnvelopeSchema = z.object({ ok: z.literal(true), data: auditListResponseSchema });

const settingsRowsSchema = z.array(z.object({ key: z.string(), value: z.unknown() }));

const dbStatRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  description: z.string(),
});

const dbStatSetRowSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  stat_ids: z.array(z.string().uuid()),
  scale_min: z.coerce.number(),
  scale_max: z.coerce.number(),
});

const SETTINGS_READ_FAILURE: PortResult<PublicSettings> = {
  ok: false,
  error: { code: 'network_error', message: 'Could not load the clan settings.' },
};

const STATS_READ_FAILURE: PortResult<StatsLabSnapshot> = {
  ok: false,
  error: { code: 'network_error', message: 'Could not load Stats Lab data.' },
};

const PANEL_READ_FAILURE: PortResult<never> = {
  ok: false,
  error: { code: 'network_error', message: 'Could not load clan panel data.' },
};

export function mergePublicSettings(
  rows: ReadonlyArray<{ key: string; value: unknown }>,
): PublicSettings {
  return mergePublicSettingsRows(rows);
}

export function createSupabaseAdapter({ url, anonKey }: SupabaseAdapterConfig): DataLayer {
  const functions = createFunctionsClient({ baseUrl: url, apikey: anonKey });

  async function loadReadClient() {
    const { createClient } = await import('@supabase/supabase-js');
    return createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  const auth: AuthPort = {
    login: (request: LoginRequest) =>
      functions.call({ name: 'login-auth', body: request, responseSchema: sessionSchema }),
    changePassword: (token: string, request: ChangePasswordRequest) =>
      functions.call({
        name: 'change-password',
        body: request,
        responseSchema: sessionSchema,
        token,
      }),
  };

  async function dispatchAdminAction(
    token: string,
    action: AdminAction,
  ): Promise<PortResult<undefined>> {
    const result = await functions.call({
      name: 'admin-api',
      body: action,
      responseSchema: adminAckSchema,
      token,
    });
    return result.ok ? { ok: true, value: undefined } : result;
  }

  const data: DataPort = {
    async readPublicSettings() {
      try {
        const client = await loadReadClient();
        const { data: rows, error } = await client
          .from('settings')
          .select('key, value')
          .in('key', ['visitor_visibility', 'stat_axis_max']);
        if (error) return SETTINGS_READ_FAILURE;
        const parsed = settingsRowsSchema.safeParse(rows);
        return parsed.success
          ? { ok: true, value: mergePublicSettings(parsed.data) }
          : SETTINGS_READ_FAILURE;
      } catch {
        return SETTINGS_READ_FAILURE;
      }
    },

    async readStatsLabData() {
      try {
        const client = await loadReadClient();
        const [statsRes, setsRes, settingsRes] = await Promise.all([
          client.from('stats_library').select('id, name, description').order('created_at'),
          client
            .from('stat_sets')
            .select('id, name, stat_ids, scale_min, scale_max')
            .order('created_at'),
          client
            .from('settings')
            .select('key, value')
            .in('key', ['visitor_visibility', 'stat_axis_max', 'stats_lab_published']),
        ]);

        if (statsRes.error || setsRes.error || settingsRes.error) {
          return STATS_READ_FAILURE;
        }

        const rawStats = z.array(dbStatRowSchema).safeParse(statsRes.data);
        const rawSets = z.array(dbStatSetRowSchema).safeParse(setsRes.data);
        const rawSettings = settingsRowsSchema.safeParse(settingsRes.data);
        if (!rawStats.success || !rawSets.success || !rawSettings.success) {
          return STATS_READ_FAILURE;
        }

        const stats = rawStats.data
          .map((row) => statItemSchema.safeParse(row))
          .filter((item) => item.success)
          .map((item) => item.data);

        const statSets = rawSets.data
          .map((row) =>
            statSetSchema.safeParse({
              id: row.id,
              name: row.name,
              statIds: row.stat_ids,
              scaleMin: row.scale_min,
              scaleMax: row.scale_max,
            }),
          )
          .filter((item) => item.success)
          .map((item) => item.data);

        const mergedSettings = mergePublicSettings(rawSettings.data);
        const publishedRow = rawSettings.data.find((row) => row.key === 'stats_lab_published');
        const parsedPublished = publishedStatsLabSchema.safeParse(publishedRow?.value);

        return {
          ok: true,
          value: {
            stats,
            statSets,
            published: parsedPublished.success ? parsedPublished.data : null,
            statAxisMax: mergedSettings.statAxisMax,
          },
        };
      } catch {
        return STATS_READ_FAILURE;
      }
    },

    async readPanelData(token?: string) {
      if (token) {
        const result = await functions.call({
          name: 'admin-api',
          body: { action: 'admin.readPanelData' },
          responseSchema: panelDataResponseSchema,
          token,
        });
        return result.ok ? { ok: true, value: result.value.data } : result;
      }

      try {
        const client = await loadReadClient();
        const [
          settingsRes,
          rolesRes,
          membersRes,
          memberRolesRes,
          statsRes,
          statSetsRes,
          memberStatsRes,
          resultFieldsRes,
          resultsRes,
          gradeConfigRes,
          warsRes,
          warParticipantsRes,
          achievementsRes,
          memberAchievementsRes,
        ] = await Promise.all([
          client.from('settings').select('key, value'),
          client
            .from('roles')
            .select('id, name, color, icon, position, permissions')
            .order('position'),
          client
            .from('members')
            .select('id, display_name, roblox_username, status, join_date, tags, deleted_at')
            .order('display_name'),
          client.from('member_roles').select('member_id, role_id'),
          client.from('stats_library').select('id, name, description').order('created_at'),
          client
            .from('stat_sets')
            .select('id, name, stat_ids, scale_min, scale_max')
            .order('created_at'),
          client.from('member_stats').select('member_id, stat_id, value'),
          client
            .from('result_fields')
            .select(
              'id, name, field_type, unit, min_value, target_value, max_value, direction, weight, active, period_scope, options',
            )
            .order('created_at'),
          client
            .from('results')
            .select(
              'member_id, field_id, period_key, period_start, period_end, value_numeric, value_text',
            ),
          client.from('grade_config').select('name, bands').eq('name', 'default'),
          client
            .from('wars')
            .select('id, opponent, war_date, war_type, result, score, screenshot_urls')
            .order('war_date', { ascending: false }),
          client.from('war_participants').select('war_id, member_id, note'),
          client
            .from('achievements')
            .select('id, slug, name, description, rule, badge_variant')
            .order('created_at'),
          client
            .from('member_achievements')
            .select('id, member_id, achievement_id, awarded_at, revoked_at'),
        ]);

        if (settingsRes.error) return PANEL_READ_FAILURE;

        return {
          ok: true,
          value: assemblePanelSnapshot({
            settingsRows: settingsRes.data,
            roleRows: rolesRes.data ?? [],
            memberRows: membersRes.data ?? [],
            memberRoleRows: memberRolesRes.data ?? [],
            memberPrivateRows: [],
            statRows: statsRes.data ?? [],
            statSetRows: statSetsRes.data ?? [],
            memberStatRows: memberStatsRes.data ?? [],
            resultFieldRows: resultFieldsRes.data ?? [],
            resultRows: resultsRes.data ?? [],
            gradeConfigRows: gradeConfigRes.data ?? [],
            warRows: warsRes.data ?? [],
            warParticipantRows: warParticipantsRes.data ?? [],
            achievementRows: achievementsRes.data ?? [],
            memberAchievementRows: memberAchievementsRes.data ?? [],
          }),
        };
      } catch {
        return PANEL_READ_FAILURE;
      }
    },

    async readAuditLog(token: string, query?: AuditListQuery) {
      const result = await functions.call({
        name: 'admin-api',
        body: { action: 'audit.list', payload: query ?? {} },
        responseSchema: auditListEnvelopeSchema,
        token,
      });
      return result.ok ? { ok: true, value: result.value.data } : result;
    },

    updateVisitorVisibility: (token: string, visibility: VisitorVisibility) =>
      dispatchAdminAction(token, {
        action: 'settings.updateVisitorVisibility',
        payload: visibility,
      }),

    dispatchAdminAction,
  };

  return { mode: 'supabase', auth, data };
}
