import type { AdminStore } from './admin-types.ts';
import type { AuthSecrets } from './auth-types.ts';
import {
  adminActionSchema,
  type AdminAction,
  type AdminActionName,
  type Permission,
  type SessionClaims,
} from './contracts.ts';
import { failure, UNAUTHORIZED_FAILURE, type ServiceFailure } from './service-result.ts';
import { verifySession } from './token.ts';

export const ACTION_PERMISSIONS: Readonly<Record<AdminActionName, readonly Permission[]>> = {
  'session.ping': [],
  'admin.readPanelData': [],
  'audit.list': ['view_logs'],
  'settings.updateVisitorVisibility': [],
  'settings.updateStatAxisMax': [],
  'stats.create': ['edit_stats'],
  'stats.update': ['edit_stats'],
  'stats.delete': ['edit_stats'],
  'statSets.upsert': ['edit_stats'],
  'statSets.delete': ['edit_stats'],
  'statsLab.savePublished': ['edit_stats'],
  'members.create': ['edit_members'],
  'members.update': ['edit_members'],
  'members.softDelete': ['edit_members'],
  'members.restore': ['edit_members'],
  'members.bulkStatus': ['edit_members'],
  'members.bulkRole': ['edit_members', 'manage_roles'],
  'memberStats.saveBatch': ['edit_stats'],
  'roles.create': ['manage_roles'],
  'roles.update': ['manage_roles'],
  'roles.reorder': ['manage_roles'],
  'roles.delete': ['manage_roles'],
  'resultFields.upsert': ['edit_results'],
  'resultFields.delete': ['edit_results'],
  'results.saveBatch': ['edit_results'],
  'gradeConfig.update': ['edit_results'],
  'wars.upsert': ['edit_results'],
  'wars.delete': ['edit_results'],
  'achievements.upsert': ['edit_results'],
  'achievements.delete': ['edit_results'],
  'achievements.awardBatch': ['edit_results'],
  'achievements.setRevoked': ['edit_results'],
  'backup.restore': [],
};

const ADMIN_ONLY_ACTIONS = new Set<AdminActionName>([
  'settings.updateVisitorVisibility',
  'settings.updateStatAxisMax',
  'backup.restore',
]);

const READ_ONLY_ACTIONS = new Set<AdminActionName>(['admin.readPanelData', 'audit.list']);

export interface AdminApiDependencies {
  secrets: Pick<AuthSecrets, 'sessionSecret'>;
  store: AdminStore;
  nowMs?: () => number;
}

export type AdminApiResult =
  { ok: true; status: 200; data: { ok: true; data?: unknown } } | ServiceFailure;

function hasPermissions(claims: SessionClaims, action: AdminAction): boolean {
  if (claims.tier === 'admin') return true;
  if (ADMIN_ONLY_ACTIONS.has(action.action)) return false;
  const required = ACTION_PERMISSIONS[action.action];
  return required.every((perm) => claims.perms.includes(perm));
}

function targetForAction(action: AdminAction): {
  entity: string;
  entityId: string | null;
  summary: Record<string, unknown>;
} {
  switch (action.action) {
    case 'session.ping':
      return { entity: 'session', entityId: null, summary: {} };
    case 'admin.readPanelData':
      return { entity: 'panel', entityId: null, summary: {} };
    case 'audit.list':
      return { entity: 'audit_log', entityId: null, summary: {} };
    case 'settings.updateVisitorVisibility':
      return {
        entity: 'settings',
        entityId: 'visitor_visibility',
        summary: { keys: Object.keys(action.payload), payload: action.payload },
      };
    case 'settings.updateStatAxisMax':
      return {
        entity: 'settings',
        entityId: 'stat_axis_max',
        summary: { statAxisMax: action.payload.statAxisMax },
      };
    case 'stats.create':
      return {
        entity: 'stats_library',
        entityId: action.payload.id ?? null,
        summary: { name: action.payload.name },
      };
    case 'stats.update':
      return {
        entity: 'stats_library',
        entityId: action.payload.id,
        summary: { name: action.payload.name },
      };
    case 'stats.delete':
      return {
        entity: 'stats_library',
        entityId: action.payload.id,
        summary: { deleted: true },
      };
    case 'statSets.upsert':
      return {
        entity: 'stat_sets',
        entityId: action.payload.id ?? null,
        summary: { name: action.payload.name, axes: action.payload.statIds.length },
      };
    case 'statSets.delete':
      return {
        entity: 'stat_sets',
        entityId: action.payload.id,
        summary: { deleted: true },
      };
    case 'statsLab.savePublished':
      return {
        entity: 'settings',
        entityId: 'stats_lab_published',
        summary: {
          axes: action.payload.selectedStatIds.length,
          playerName: action.payload.playerName,
        },
      };
    case 'members.create':
      return {
        entity: 'members',
        entityId: action.payload.id ?? null,
        summary: {
          displayName: action.payload.displayName,
          robloxUsername: action.payload.robloxUsername,
        },
      };
    case 'members.update':
      return {
        entity: 'members',
        entityId: action.payload.id,
        summary: { displayName: action.payload.displayName, status: action.payload.status },
      };
    case 'members.softDelete':
      return { entity: 'members', entityId: action.payload.id, summary: { deleted: true } };
    case 'members.restore':
      return { entity: 'members', entityId: action.payload.id, summary: { restored: true } };
    case 'members.bulkStatus':
      return {
        entity: 'members',
        entityId: null,
        summary: { count: action.payload.memberIds.length, status: action.payload.status },
      };
    case 'members.bulkRole':
      return {
        entity: 'member_roles',
        entityId: action.payload.roleId,
        summary: {
          operation: action.payload.operation,
          count: action.payload.memberIds.length,
        },
      };
    case 'memberStats.saveBatch':
      return {
        entity: 'member_stats',
        entityId: action.payload.memberId,
        summary: { count: action.payload.entries.length },
      };
    case 'roles.create':
      return {
        entity: 'roles',
        entityId: action.payload.id ?? null,
        summary: { name: action.payload.name },
      };
    case 'roles.update':
      return {
        entity: 'roles',
        entityId: action.payload.id,
        summary: { name: action.payload.name, permissions: action.payload.permissions.length },
      };
    case 'roles.reorder':
      return {
        entity: 'roles',
        entityId: null,
        summary: { count: action.payload.roleIds.length },
      };
    case 'roles.delete':
      return {
        entity: 'roles',
        entityId: action.payload.id,
        summary: { reassignToRoleId: action.payload.reassignToRoleId ?? null },
      };
    case 'resultFields.upsert':
      return {
        entity: 'result_fields',
        entityId: action.payload.id ?? null,
        summary: { name: action.payload.name, weight: action.payload.weight },
      };
    case 'resultFields.delete':
      return {
        entity: 'result_fields',
        entityId: action.payload.id,
        summary: { deleted: true },
      };
    case 'results.saveBatch':
      return {
        entity: 'results',
        entityId: action.payload.memberId,
        summary: {
          periodKey: action.payload.periodKey,
          count: action.payload.entries.length,
        },
      };
    case 'gradeConfig.update':
      return {
        entity: 'grade_config',
        entityId: 'default',
        summary: { bands: action.payload.bands },
      };
    case 'wars.upsert':
      return {
        entity: 'wars',
        entityId: action.payload.id ?? null,
        summary: {
          opponent: action.payload.opponent,
          result: action.payload.result,
          participants: action.payload.participants.length,
        },
      };
    case 'wars.delete':
      return { entity: 'wars', entityId: action.payload.id, summary: { deleted: true } };
    case 'achievements.upsert':
      return {
        entity: 'achievements',
        entityId: action.payload.id ?? null,
        summary: { slug: action.payload.slug, name: action.payload.name },
      };
    case 'achievements.delete':
      return { entity: 'achievements', entityId: action.payload.id, summary: { deleted: true } };
    case 'achievements.awardBatch':
      return {
        entity: 'member_achievements',
        entityId: null,
        summary: { awardsCount: action.payload.awards.length },
      };
    case 'achievements.setRevoked':
      return {
        entity: 'member_achievements',
        entityId: action.payload.achievementId,
        summary: {
          memberId: action.payload.memberId,
          revoked: action.payload.revoked,
        },
      };
    case 'backup.restore':
      return {
        entity: 'backup',
        entityId: null,
        summary: {
          members: action.payload.data.members.length,
          roles: action.payload.data.roles.length,
          wars: action.payload.data.wars.length,
        },
      };
  }
}

export function createAdminApi({ secrets, store, nowMs = () => Date.now() }: AdminApiDependencies) {
  async function handle(token: string | undefined, rawBody: unknown): Promise<AdminApiResult> {
    if (!token) return UNAUTHORIZED_FAILURE;

    const verified = await verifySession(token, secrets.sessionSecret, Math.floor(nowMs() / 1000));
    if (!verified.ok) return UNAUTHORIZED_FAILURE;

    const claims = verified.claims;
    if (claims.mustChangePassword) {
      return failure(
        403,
        'password_change_required',
        'Change the initial password before performing any action',
      );
    }

    const parsed = adminActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return failure(
        400,
        'invalid_request',
        parsed.error.issues[0]?.message ?? 'Invalid admin request payload',
      );
    }

    const action = parsed.data;
    if (!hasPermissions(claims, action)) {
      return failure(403, 'forbidden', 'You do not have permission for this action');
    }

    if (READ_ONLY_ACTIONS.has(action.action)) {
      if (!store.readAction) {
        return failure(500, 'server_error', 'Read handler is not configured');
      }
      const data = await store.readAction(action);
      return { ok: true, status: 200, data: { ok: true, data } };
    }

    const target = targetForAction(action);

    await store.writeAudit({
      actor: claims.sub,
      tier: claims.tier,
      action: action.action,
      entity: target.entity,
      entityId: target.entityId,
      summary: target.summary,
      viaMasterKey: claims.viaMasterKey,
    });

    await store.applyAction(action);

    return { ok: true, status: 200, data: { ok: true } };
  }

  return { handle };
}
