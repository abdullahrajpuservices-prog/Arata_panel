import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminStore } from './admin-types.ts';
import type { AuditEntry, AuthStore, CredentialRecord, FailureRecord } from './auth-types.ts';
import {
  auditLogRowSchema,
  type AdminAction,
  type AuditListResponse,
  type AuditLogRow,
} from './contracts.ts';
import { assemblePanelSnapshot } from './panel-snapshot.ts';

const CREDENTIAL_KEY = 'admin_credential';

function parseCredentialValue(value: unknown): CredentialRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record['saltBase64'] !== 'string' ||
    typeof record['hashBase64'] !== 'string' ||
    typeof record['iterations'] !== 'number' ||
    typeof record['mustChangePassword'] !== 'boolean'
  ) {
    return null;
  }
  const base: CredentialRecord = {
    saltBase64: record['saltBase64'],
    hashBase64: record['hashBase64'],
    iterations: record['iterations'],
    mustChangePassword: record['mustChangePassword'],
  };
  if (typeof record['lastChangedAtMs'] === 'number') {
    base.lastChangedAtMs = record['lastChangedAtMs'];
  }
  return base;
}

async function insertAuditRow(client: SupabaseClient, entry: AuditEntry): Promise<void> {
  const { error } = await client.from('audit_log').insert({
    actor: entry.actor,
    tier: entry.tier,
    action: entry.action,
    entity: entry.entity,
    entity_id: entry.entityId,
    summary: entry.summary,
    via_master_key: entry.viaMasterKey,
  });
  if (error) {
    throw new Error(`Failed to write audit log: ${error.message}`);
  }
}

export function createSupabaseAuthStore(client: SupabaseClient): AuthStore {
  async function readCredential(): Promise<CredentialRecord | null> {
    const { data, error } = await client
      .from('private_settings')
      .select('value')
      .eq('key', CREDENTIAL_KEY)
      .maybeSingle();
    if (error) {
      throw new Error(`Failed to read credential: ${error.message}`);
    }
    if (!data) return null;
    return parseCredentialValue((data as { value: unknown }).value);
  }

  async function createCredentialIfAbsent(record: CredentialRecord): Promise<CredentialRecord> {
    const { error } = await client
      .from('private_settings')
      .upsert(
        { key: CREDENTIAL_KEY, value: record },
        { onConflict: 'key', ignoreDuplicates: true },
      );
    if (error) {
      throw new Error(`Failed to initialize credential: ${error.message}`);
    }
    const stored = await readCredential();
    if (!stored) {
      throw new Error('Initialized credential could not be read back');
    }
    return stored;
  }

  async function replaceCredential(record: CredentialRecord): Promise<void> {
    const { error } = await client
      .from('private_settings')
      .upsert({ key: CREDENTIAL_KEY, value: record }, { onConflict: 'key' });
    if (error) {
      throw new Error(`Failed to update credential: ${error.message}`);
    }
  }

  async function listFailureTimestamps(ipHash: string, sinceMs: number): Promise<number[]> {
    const sinceIso = new Date(sinceMs).toISOString();
    const { data, error } = await client
      .from('login_attempts')
      .select('attempted_at')
      .eq('ip_hash', ipHash)
      .gte('attempted_at', sinceIso);
    if (error) {
      throw new Error(`Failed to read login attempts: ${error.message}`);
    }
    return (data as Array<{ attempted_at: string }>).map((row) => Date.parse(row.attempted_at));
  }

  async function recordFailure(failure: FailureRecord): Promise<void> {
    const { error } = await client.from('login_attempts').insert({
      ip_hash: failure.ipHash,
      display_name: failure.displayName,
      attempted_at: new Date(failure.attemptedAtMs).toISOString(),
    });
    if (error) {
      throw new Error(`Failed to record login attempt: ${error.message}`);
    }
  }

  return {
    readCredential,
    createCredentialIfAbsent,
    replaceCredential,
    listFailureTimestamps,
    recordFailure,
    recordAudit: (entry) => insertAuditRow(client, entry),
  };
}

async function clearTable(client: SupabaseClient, table: string): Promise<void> {
  const { error } = await client
    .from(table)
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) {
    throw new Error(`Failed to clear ${table}: ${error.message}`);
  }
}

async function readFullSnapshot(client: SupabaseClient) {
  const [
    settingsRes,
    rolesRes,
    membersRes,
    memberRolesRes,
    memberPrivateRes,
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
    client.from('roles').select('id, name, color, icon, position, permissions').order('position'),
    client
      .from('members')
      .select('id, display_name, roblox_username, status, join_date, tags, deleted_at')
      .is('deleted_at', null)
      .order('display_name'),
    client.from('member_roles').select('member_id, role_id'),
    client.from('member_private').select('member_id, discord_tag, notes'),
    client.from('stats_library').select('id, name, description').order('created_at'),
    client.from('stat_sets').select('id, name, stat_ids, scale_min, scale_max').order('created_at'),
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

  const errors = [
    settingsRes.error,
    rolesRes.error,
    membersRes.error,
    memberRolesRes.error,
    memberPrivateRes.error,
    statsRes.error,
    statSetsRes.error,
    memberStatsRes.error,
    resultFieldsRes.error,
    resultsRes.error,
    gradeConfigRes.error,
    warsRes.error,
    warParticipantsRes.error,
    achievementsRes.error,
    memberAchievementsRes.error,
  ].filter(Boolean);

  if (errors[0]) {
    throw new Error(`Failed to load admin snapshot: ${errors[0].message}`);
  }

  return assemblePanelSnapshot({
    settingsRows: settingsRes.data,
    roleRows: rolesRes.data,
    memberRows: membersRes.data,
    memberRoleRows: memberRolesRes.data,
    memberPrivateRows: memberPrivateRes.data,
    statRows: statsRes.data,
    statSetRows: statSetsRes.data,
    memberStatRows: memberStatsRes.data,
    resultFieldRows: resultFieldsRes.data,
    resultRows: resultsRes.data,
    gradeConfigRows: gradeConfigRes.data,
    warRows: warsRes.data,
    warParticipantRows: warParticipantsRes.data,
    achievementRows: achievementsRes.data,
    memberAchievementRows: memberAchievementsRes.data,
  });
}

async function syncWarCountsToPeriod(client: SupabaseClient, periodKey: string): Promise<void> {
  const [fieldsRes, warsRes, partsRes] = await Promise.all([
    client.from('result_fields').select('id, name'),
    client.from('wars').select('id, result'),
    client.from('war_participants').select('war_id, member_id'),
  ]);
  if (fieldsRes.error || warsRes.error || partsRes.error) return;

  const fields = (fieldsRes.data ?? []) as Array<{ id: string; name: string }>;
  const joinedField = fields.find((f) => f.name.trim().toLowerCase() === 'wars joined');
  const wonField = fields.find((f) => f.name.trim().toLowerCase() === 'wars won');
  if (!joinedField && !wonField) return;

  const warResultMap = new Map<string, string>(
    ((warsRes.data ?? []) as Array<{ id: string; result: string }>).map((w) => [w.id, w.result]),
  );

  const counts = new Map<string, { joined: number; won: number }>();
  for (const part of (partsRes.data ?? []) as Array<{ war_id: string; member_id: string }>) {
    const prev = counts.get(part.member_id) ?? { joined: 0, won: 0 };
    prev.joined += 1;
    if (warResultMap.get(part.war_id) === 'win') {
      prev.won += 1;
    }
    counts.set(part.member_id, prev);
  }

  const upserts: Array<{
    member_id: string;
    field_id: string;
    period_key: string;
    value_numeric: number;
    value_text: null;
  }> = [];
  for (const [memberId, totals] of counts) {
    if (joinedField) {
      upserts.push({
        member_id: memberId,
        field_id: joinedField.id,
        period_key: periodKey,
        value_numeric: totals.joined,
        value_text: null,
      });
    }
    if (wonField) {
      upserts.push({
        member_id: memberId,
        field_id: wonField.id,
        period_key: periodKey,
        value_numeric: totals.won,
        value_text: null,
      });
    }
  }
  if (upserts.length > 0) {
    await client.from('results').upsert(upserts, { onConflict: 'member_id,field_id,period_key' });
  }
}

export function createSupabaseAdminStore(client: SupabaseClient): AdminStore {
  return {
    writeAudit: (entry) => insertAuditRow(client, entry),

    async readAction(action: AdminAction): Promise<unknown> {
      if (action.action === 'admin.readPanelData') {
        return readFullSnapshot(client);
      }

      if (action.action === 'audit.list') {
        const limit = action.payload.limit ?? 25;
        const offset = action.payload.offset ?? 0;
        let query = client
          .from('audit_log')
          .select(
            'id, actor, tier, action, entity, entity_id, summary, via_master_key, created_at',
            {
              count: 'exact',
            },
          )
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);

        if (action.payload.actionPrefix) {
          query = query.like('action', `${action.payload.actionPrefix}%`);
        }
        if (action.payload.actor) {
          query = query.ilike('actor', `%${action.payload.actor}%`);
        }

        const { data, count, error } = await query;
        if (error) {
          throw new Error(`Failed to read audit log: ${error.message}`);
        }

        const rows: AuditLogRow[] = [];
        for (const item of (data ?? []) as Array<Record<string, unknown>>) {
          const parsed = auditLogRowSchema.safeParse({
            id: item['id'],
            actor: item['actor'],
            tier: item['tier'],
            action: item['action'],
            entity: item['entity'],
            entityId: item['entity_id'] ?? null,
            summary: item['summary'] ?? {},
            viaMasterKey: Boolean(item['via_master_key']),
            createdAt: item['created_at'],
          });
          if (parsed.success) rows.push(parsed.data);
        }

        const response: AuditListResponse = { rows, total: count ?? rows.length };
        return response;
      }

      return null;
    },

    async applyAction(action: AdminAction): Promise<void> {
      switch (action.action) {
        case 'session.ping':
        case 'admin.readPanelData':
        case 'audit.list':
          return;
        case 'settings.updateVisitorVisibility': {
          const { error } = await client
            .from('settings')
            .upsert({ key: 'visitor_visibility', value: action.payload }, { onConflict: 'key' });
          if (error) throw new Error(`Failed to update visitor visibility: ${error.message}`);
          return;
        }
        case 'settings.updateStatAxisMax': {
          const { error } = await client
            .from('settings')
            .upsert(
              { key: 'stat_axis_max', value: action.payload.statAxisMax },
              { onConflict: 'key' },
            );
          if (error) throw new Error(`Failed to update stat axis max: ${error.message}`);
          return;
        }
        case 'stats.create': {
          const { error } = action.payload.id
            ? await client.from('stats_library').insert({
                id: action.payload.id,
                name: action.payload.name,
                description: action.payload.description,
              })
            : await client.from('stats_library').insert({
                name: action.payload.name,
                description: action.payload.description,
              });
          if (error) throw new Error(`Failed to create stat: ${error.message}`);
          return;
        }
        case 'stats.update': {
          const { error } = await client
            .from('stats_library')
            .update({ name: action.payload.name, description: action.payload.description })
            .eq('id', action.payload.id);
          if (error) throw new Error(`Failed to update stat: ${error.message}`);
          return;
        }
        case 'stats.delete': {
          const { error } = await client.from('stats_library').delete().eq('id', action.payload.id);
          if (error) throw new Error(`Failed to delete stat: ${error.message}`);
          return;
        }
        case 'statSets.upsert': {
          const row = {
            ...(action.payload.id ? { id: action.payload.id } : {}),
            name: action.payload.name,
            stat_ids: action.payload.statIds,
            scale_min: action.payload.scaleMin,
            scale_max: action.payload.scaleMax,
          };
          const { error } = await client.from('stat_sets').upsert(row, { onConflict: 'id' });
          if (error) throw new Error(`Failed to save stat set: ${error.message}`);
          return;
        }
        case 'statSets.delete': {
          const { error } = await client.from('stat_sets').delete().eq('id', action.payload.id);
          if (error) throw new Error(`Failed to delete stat set: ${error.message}`);
          return;
        }
        case 'statsLab.savePublished': {
          const { error } = await client
            .from('settings')
            .upsert({ key: 'stats_lab_published', value: action.payload }, { onConflict: 'key' });
          if (error) throw new Error(`Failed to publish Stats Lab state: ${error.message}`);
          return;
        }
        case 'members.create': {
          const memberId = action.payload.id ?? crypto.randomUUID();
          const { error: memberError } = await client.from('members').insert({
            id: memberId,
            display_name: action.payload.displayName,
            roblox_username: action.payload.robloxUsername,
            status: action.payload.status,
            join_date: action.payload.joinDate,
            tags: action.payload.tags,
          });
          if (memberError) throw new Error(`Failed to create member: ${memberError.message}`);

          const { error: privError } = await client.from('member_private').upsert(
            {
              member_id: memberId,
              discord_tag: action.payload.discordTag,
              notes: action.payload.notes,
            },
            { onConflict: 'member_id' },
          );
          if (privError)
            throw new Error(`Failed to save private member data: ${privError.message}`);

          if (action.payload.roleIds.length > 0) {
            const { error: roleError } = await client.from('member_roles').insert(
              action.payload.roleIds.map((roleId) => ({
                member_id: memberId,
                role_id: roleId,
              })),
            );
            if (roleError) throw new Error(`Failed to assign member roles: ${roleError.message}`);
          }
          return;
        }
        case 'members.update': {
          const { error: memberError } = await client
            .from('members')
            .update({
              display_name: action.payload.displayName,
              roblox_username: action.payload.robloxUsername,
              status: action.payload.status,
              join_date: action.payload.joinDate,
              tags: action.payload.tags,
            })
            .eq('id', action.payload.id);
          if (memberError) throw new Error(`Failed to update member: ${memberError.message}`);

          const { error: privError } = await client.from('member_private').upsert(
            {
              member_id: action.payload.id,
              discord_tag: action.payload.discordTag,
              notes: action.payload.notes,
            },
            { onConflict: 'member_id' },
          );
          if (privError)
            throw new Error(`Failed to update private member data: ${privError.message}`);

          const { error: delRolesError } = await client
            .from('member_roles')
            .delete()
            .eq('member_id', action.payload.id);
          if (delRolesError)
            throw new Error(`Failed to update member roles: ${delRolesError.message}`);

          if (action.payload.roleIds.length > 0) {
            const { error: addRolesError } = await client.from('member_roles').insert(
              action.payload.roleIds.map((roleId) => ({
                member_id: action.payload.id,
                role_id: roleId,
              })),
            );
            if (addRolesError) {
              throw new Error(`Failed to save member roles: ${addRolesError.message}`);
            }
          }
          return;
        }
        case 'members.softDelete': {
          const { error } = await client
            .from('members')
            .update({ deleted_at: new Date().toISOString() })
            .eq('id', action.payload.id);
          if (error) throw new Error(`Failed to remove member: ${error.message}`);
          return;
        }
        case 'members.restore': {
          const { error } = await client
            .from('members')
            .update({ deleted_at: null })
            .eq('id', action.payload.id);
          if (error) throw new Error(`Failed to restore member: ${error.message}`);
          return;
        }
        case 'members.bulkStatus': {
          const { error } = await client
            .from('members')
            .update({ status: action.payload.status })
            .in('id', action.payload.memberIds);
          if (error) throw new Error(`Failed to bulk update status: ${error.message}`);
          return;
        }
        case 'members.bulkRole': {
          if (action.payload.operation === 'add') {
            const { error } = await client.from('member_roles').upsert(
              action.payload.memberIds.map((memberId) => ({
                member_id: memberId,
                role_id: action.payload.roleId,
              })),
              { onConflict: 'member_id,role_id', ignoreDuplicates: true },
            );
            if (error) throw new Error(`Failed to add role to members: ${error.message}`);
          } else {
            const { error } = await client
              .from('member_roles')
              .delete()
              .in('member_id', action.payload.memberIds)
              .eq('role_id', action.payload.roleId);
            if (error) throw new Error(`Failed to remove role from members: ${error.message}`);
          }
          return;
        }
        case 'memberStats.saveBatch': {
          if (action.payload.entries.length === 0) return;
          const rows = action.payload.entries.map((entry) => ({
            member_id: action.payload.memberId,
            stat_id: entry.statId,
            value: entry.value,
          }));
          const { error } = await client
            .from('member_stats')
            .upsert(rows, { onConflict: 'member_id,stat_id' });
          if (error) throw new Error(`Failed to save member stats: ${error.message}`);
          return;
        }
        case 'roles.create': {
          const { data: maxRows } = await client
            .from('roles')
            .select('position')
            .order('position', { ascending: false })
            .limit(1);
          const highest = (maxRows as Array<{ position: number }> | null)?.[0]?.position ?? -1;
          const { error } = await client.from('roles').insert({
            ...(action.payload.id ? { id: action.payload.id } : {}),
            name: action.payload.name,
            color: action.payload.color,
            icon: action.payload.icon,
            position: highest + 1,
            permissions: action.payload.permissions,
          });
          if (error) throw new Error(`Failed to create role: ${error.message}`);
          return;
        }
        case 'roles.update': {
          const { error } = await client
            .from('roles')
            .update({
              name: action.payload.name,
              color: action.payload.color,
              icon: action.payload.icon,
              permissions: action.payload.permissions,
            })
            .eq('id', action.payload.id);
          if (error) throw new Error(`Failed to update role: ${error.message}`);
          return;
        }
        case 'roles.reorder': {
          for (let index = 0; index < action.payload.roleIds.length; index += 1) {
            const roleId = action.payload.roleIds[index];
            if (!roleId) continue;
            const { error } = await client
              .from('roles')
              .update({ position: index })
              .eq('id', roleId);
            if (error) throw new Error(`Failed to reorder roles: ${error.message}`);
          }
          return;
        }
        case 'roles.delete': {
          if (action.payload.reassignToRoleId) {
            const { data: holders } = await client
              .from('member_roles')
              .select('member_id')
              .eq('role_id', action.payload.id);
            const memberIds = ((holders ?? []) as Array<{ member_id: string }>).map(
              (r) => r.member_id,
            );
            if (memberIds.length > 0) {
              const targetRoleId = action.payload.reassignToRoleId;
              const { error: reassignError } = await client.from('member_roles').upsert(
                memberIds.map((memberId) => ({
                  member_id: memberId,
                  role_id: targetRoleId,
                })),
                { onConflict: 'member_id,role_id', ignoreDuplicates: true },
              );
              if (reassignError)
                throw new Error(`Failed to reassign members: ${reassignError.message}`);
            }
          }
          const { error } = await client.from('roles').delete().eq('id', action.payload.id);
          if (error) throw new Error(`Failed to delete role: ${error.message}`);
          return;
        }
        case 'resultFields.upsert': {
          const { error } = await client.from('result_fields').upsert(
            {
              ...(action.payload.id ? { id: action.payload.id } : {}),
              name: action.payload.name,
              field_type: action.payload.fieldType,
              unit: action.payload.unit,
              min_value: action.payload.minValue,
              target_value: action.payload.targetValue,
              max_value: action.payload.maxValue,
              direction: action.payload.direction,
              weight: action.payload.weight,
              active: action.payload.active,
              period_scope: action.payload.periodScope,
              options: action.payload.options,
            },
            { onConflict: 'id' },
          );
          if (error) throw new Error(`Failed to save result field: ${error.message}`);
          return;
        }
        case 'resultFields.delete': {
          const { error } = await client.from('result_fields').delete().eq('id', action.payload.id);
          if (error) throw new Error(`Failed to delete result field: ${error.message}`);
          return;
        }
        case 'results.saveBatch': {
          const toUpsert: Array<{
            member_id: string;
            field_id: string;
            period_key: string;
            period_start: string | null;
            period_end: string | null;
            value_numeric: number | null;
            value_text: string | null;
          }> = [];
          const toDeleteFieldIds: string[] = [];

          for (const entry of action.payload.entries) {
            if (entry.valueNumeric === null && entry.valueText === null) {
              toDeleteFieldIds.push(entry.fieldId);
            } else {
              toUpsert.push({
                member_id: action.payload.memberId,
                field_id: entry.fieldId,
                period_key: action.payload.periodKey,
                period_start: action.payload.periodStart,
                period_end: action.payload.periodEnd,
                value_numeric: entry.valueNumeric,
                value_text: entry.valueText,
              });
            }
          }

          if (toDeleteFieldIds.length > 0) {
            const { error } = await client
              .from('results')
              .delete()
              .eq('member_id', action.payload.memberId)
              .eq('period_key', action.payload.periodKey)
              .in('field_id', toDeleteFieldIds);
            if (error) throw new Error(`Failed to clear blank results: ${error.message}`);
          }

          if (toUpsert.length > 0) {
            const { error } = await client
              .from('results')
              .upsert(toUpsert, { onConflict: 'member_id,field_id,period_key' });
            if (error) throw new Error(`Failed to save results: ${error.message}`);
          }
          return;
        }
        case 'gradeConfig.update': {
          const { error } = await client
            .from('grade_config')
            .upsert({ name: 'default', bands: action.payload.bands }, { onConflict: 'name' });
          if (error) throw new Error(`Failed to update grade bands: ${error.message}`);
          return;
        }
        case 'wars.upsert': {
          const warId = action.payload.id ?? crypto.randomUUID();
          const { error: warError } = await client.from('wars').upsert(
            {
              id: warId,
              opponent: action.payload.opponent,
              war_date: action.payload.warDate,
              war_type: action.payload.warType,
              result: action.payload.result,
              score: action.payload.score,
              screenshot_urls: action.payload.screenshotUrls,
            },
            { onConflict: 'id' },
          );
          if (warError) throw new Error(`Failed to save war: ${warError.message}`);

          const { error: delParts } = await client
            .from('war_participants')
            .delete()
            .eq('war_id', warId);
          if (delParts) throw new Error(`Failed to update war participants: ${delParts.message}`);

          if (action.payload.participants.length > 0) {
            const { error: addParts } = await client.from('war_participants').insert(
              action.payload.participants.map((p) => ({
                war_id: warId,
                member_id: p.memberId,
                note: p.note,
              })),
            );
            if (addParts) throw new Error(`Failed to save war participants: ${addParts.message}`);
          }

          if (action.payload.syncResultPeriodKey) {
            await syncWarCountsToPeriod(client, action.payload.syncResultPeriodKey);
          }
          return;
        }
        case 'wars.delete': {
          const { error } = await client.from('wars').delete().eq('id', action.payload.id);
          if (error) throw new Error(`Failed to delete war: ${error.message}`);
          return;
        }
        case 'achievements.upsert': {
          const { error } = await client.from('achievements').upsert(
            {
              ...(action.payload.id ? { id: action.payload.id } : {}),
              slug: action.payload.slug,
              name: action.payload.name,
              description: action.payload.description,
              rule: action.payload.rule,
              badge_variant: action.payload.badgeVariant,
            },
            { onConflict: 'id' },
          );
          if (error) throw new Error(`Failed to save achievement: ${error.message}`);
          return;
        }
        case 'achievements.delete': {
          const { error } = await client.from('achievements').delete().eq('id', action.payload.id);
          if (error) throw new Error(`Failed to delete achievement: ${error.message}`);
          return;
        }
        case 'achievements.awardBatch': {
          if (action.payload.awards.length === 0) return;
          const { error } = await client.from('member_achievements').upsert(
            action.payload.awards.map((award) => ({
              member_id: award.memberId,
              achievement_id: award.achievementId,
            })),
            { onConflict: 'member_id,achievement_id', ignoreDuplicates: true },
          );
          if (error) throw new Error(`Failed to award achievements: ${error.message}`);
          return;
        }
        case 'achievements.setRevoked': {
          const { error } = await client
            .from('member_achievements')
            .update({ revoked_at: action.payload.revoked ? new Date().toISOString() : null })
            .eq('member_id', action.payload.memberId)
            .eq('achievement_id', action.payload.achievementId);
          if (error) throw new Error(`Failed to update achievement status: ${error.message}`);
          return;
        }
        case 'backup.restore': {
          const data = action.payload.data;
          for (const table of [
            'member_achievements',
            'war_participants',
            'results',
            'member_stats',
            'member_roles',
            'member_private',
            'wars',
            'achievements',
            'result_fields',
            'stat_sets',
            'stats_library',
            'roles',
            'members',
          ]) {
            await clearTable(client, table);
          }

          await client
            .from('settings')
            .upsert(
              { key: 'visitor_visibility', value: data.settings.visitorVisibility },
              { onConflict: 'key' },
            );
          await client
            .from('settings')
            .upsert(
              { key: 'stat_axis_max', value: data.settings.statAxisMax },
              { onConflict: 'key' },
            );
          if (data.publishedStatsLab) {
            await client
              .from('settings')
              .upsert(
                { key: 'stats_lab_published', value: data.publishedStatsLab },
                { onConflict: 'key' },
              );
          } else {
            await client.from('settings').delete().eq('key', 'stats_lab_published');
          }

          await client
            .from('grade_config')
            .upsert({ name: 'default', bands: data.gradeBands }, { onConflict: 'name' });

          if (data.roles.length > 0) {
            const { error } = await client.from('roles').insert(
              data.roles.map((r) => ({
                id: r.id,
                name: r.name,
                color: r.color,
                icon: r.icon,
                position: r.position,
                permissions: r.permissions,
              })),
            );
            if (error) throw new Error(`Backup roles restore failed: ${error.message}`);
          }

          if (data.members.length > 0) {
            const { error } = await client.from('members').insert(
              data.members.map((m) => ({
                id: m.id,
                display_name: m.displayName,
                roblox_username: m.robloxUsername,
                status: m.status,
                join_date: m.joinDate,
                tags: m.tags,
                deleted_at: m.deletedAt,
              })),
            );
            if (error) throw new Error(`Backup members restore failed: ${error.message}`);
          }

          if (data.memberPrivate.length > 0) {
            const { error } = await client.from('member_private').insert(
              data.memberPrivate.map((p) => ({
                member_id: p.memberId,
                discord_tag: p.discordTag,
                notes: p.notes,
              })),
            );
            if (error) throw new Error(`Backup private data restore failed: ${error.message}`);
          }

          const memberRoleRows = data.members.flatMap((m) =>
            m.roleIds.map((roleId) => ({ member_id: m.id, role_id: roleId })),
          );
          if (memberRoleRows.length > 0) {
            const { error } = await client.from('member_roles').insert(memberRoleRows);
            if (error) throw new Error(`Backup member roles restore failed: ${error.message}`);
          }

          if (data.stats.length > 0) {
            const { error } = await client.from('stats_library').insert(data.stats);
            if (error) throw new Error(`Backup stats restore failed: ${error.message}`);
          }

          if (data.statSets.length > 0) {
            const { error } = await client.from('stat_sets').insert(
              data.statSets.map((s) => ({
                id: s.id,
                name: s.name,
                stat_ids: s.statIds,
                scale_min: s.scaleMin,
                scale_max: s.scaleMax,
              })),
            );
            if (error) throw new Error(`Backup stat sets restore failed: ${error.message}`);
          }

          if (data.memberStats.length > 0) {
            const { error } = await client.from('member_stats').insert(
              data.memberStats.map((ms) => ({
                member_id: ms.memberId,
                stat_id: ms.statId,
                value: ms.value,
              })),
            );
            if (error) throw new Error(`Backup member stats restore failed: ${error.message}`);
          }

          if (data.resultFields.length > 0) {
            const { error } = await client.from('result_fields').insert(
              data.resultFields.map((rf) => ({
                id: rf.id,
                name: rf.name,
                field_type: rf.fieldType,
                unit: rf.unit,
                min_value: rf.minValue,
                target_value: rf.targetValue,
                max_value: rf.maxValue,
                direction: rf.direction,
                weight: rf.weight,
                active: rf.active,
                period_scope: rf.periodScope,
                options: rf.options,
              })),
            );
            if (error) throw new Error(`Backup result fields restore failed: ${error.message}`);
          }

          if (data.results.length > 0) {
            const { error } = await client.from('results').insert(
              data.results.map((r) => ({
                member_id: r.memberId,
                field_id: r.fieldId,
                period_key: r.periodKey,
                period_start: r.periodStart,
                period_end: r.periodEnd,
                value_numeric: r.valueNumeric,
                value_text: r.valueText,
              })),
            );
            if (error) throw new Error(`Backup results restore failed: ${error.message}`);
          }

          if (data.wars.length > 0) {
            const { error } = await client.from('wars').insert(
              data.wars.map((w) => ({
                id: w.id,
                opponent: w.opponent,
                war_date: w.warDate,
                war_type: w.warType,
                result: w.result,
                score: w.score,
                screenshot_urls: w.screenshotUrls,
              })),
            );
            if (error) throw new Error(`Backup wars restore failed: ${error.message}`);

            const warParts = data.wars.flatMap((w) =>
              w.participants.map((p) => ({
                war_id: w.id,
                member_id: p.memberId,
                note: p.note,
              })),
            );
            if (warParts.length > 0) {
              const { error: partErr } = await client.from('war_participants').insert(warParts);
              if (partErr)
                throw new Error(`Backup war participants restore failed: ${partErr.message}`);
            }
          }

          if (data.achievements.length > 0) {
            const { error } = await client.from('achievements').insert(
              data.achievements.map((a) => ({
                id: a.id,
                slug: a.slug,
                name: a.name,
                description: a.description,
                rule: a.rule,
                badge_variant: a.badgeVariant,
              })),
            );
            if (error) throw new Error(`Backup achievements restore failed: ${error.message}`);
          }

          if (data.memberAchievements.length > 0) {
            const { error } = await client.from('member_achievements').insert(
              data.memberAchievements.map((ma) => ({
                id: ma.id,
                member_id: ma.memberId,
                achievement_id: ma.achievementId,
                awarded_at: ma.awardedAt,
                revoked_at: ma.revokedAt,
              })),
            );
            if (error) {
              throw new Error(`Backup member achievements restore failed: ${error.message}`);
            }
          }

          return;
        }
      }
    },
  };
}
