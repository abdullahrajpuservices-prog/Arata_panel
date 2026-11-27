import { describe, expect, it } from 'vitest';
import { createAdminApi } from './admin-api-core.ts';
import type { AdminStore } from './admin-types.ts';
import { ALL_PERMISSIONS, DEFAULT_VISITOR_VISIBILITY } from './contracts.ts';
import { signSession } from './token.ts';

const SECRET = 'test-session-secret-with-at-least-32-bytes';

function createTrackingStore() {
  const events: string[] = [];
  const store: AdminStore = {
    async writeAudit(entry) {
      events.push(`audit:${entry.action}:${entry.actor}`);
    },
    async applyAction(action) {
      events.push(`apply:${action.action}`);
    },
    async readAction(action) {
      events.push(`read:${action.action}`);
      return { ok: true };
    },
  };
  return { store, events };
}

describe('admin api core guardrails', () => {
  it('enforces authentication, password change lock, Zod validation, and audit-before-write order', async () => {
    const nowSeconds = 1_700_000_000;
    const { store, events } = createTrackingStore();
    const api = createAdminApi({
      secrets: { sessionSecret: SECRET },
      store,
      nowMs: () => nowSeconds * 1000,
    });

    const missingToken = await api.handle(undefined, { action: 'session.ping' });
    expect(missingToken.ok).toBe(false);
    if (!missingToken.ok) expect(missingToken.status).toBe(401);

    const tampered = await api.handle('invalid.jwt.token', { action: 'session.ping' });
    expect(tampered.ok).toBe(false);
    if (!tampered.ok) expect(tampered.status).toBe(401);

    const seedSession = await signSession(
      {
        sub: 'Blaze',
        tier: 'admin',
        perms: [...ALL_PERMISSIONS],
        mustChangePassword: true,
        viaMasterKey: false,
      },
      SECRET,
      nowSeconds,
    );
    const blocked = await api.handle(seedSession.token, { action: 'session.ping' });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.status).toBe(403);
      expect(blocked.error.error.code).toBe('password_change_required');
    }

    const activeAdmin = await signSession(
      {
        sub: 'Blaze',
        tier: 'admin',
        perms: [...ALL_PERMISSIONS],
        mustChangePassword: false,
        viaMasterKey: false,
      },
      SECRET,
      nowSeconds,
    );

    const badBody = await api.handle(activeAdmin.token, { action: 'unknown.action' });
    expect(badBody.ok).toBe(false);
    if (!badBody.ok) expect(badBody.status).toBe(400);

    const memberSession = await signSession(
      {
        sub: 'Recruit',
        tier: 'member',
        perms: [],
        mustChangePassword: false,
        viaMasterKey: false,
      },
      SECRET,
      nowSeconds,
    );
    const memberForbidden = await api.handle(memberSession.token, {
      action: 'settings.updateVisitorVisibility',
      payload: DEFAULT_VISITOR_VISIBILITY,
    });
    expect(memberForbidden.ok).toBe(false);
    if (!memberForbidden.ok) expect(memberForbidden.status).toBe(403);

    const valid = await api.handle(activeAdmin.token, {
      action: 'settings.updateVisitorVisibility',
      payload: { ...DEFAULT_VISITOR_VISIBILITY, results: true },
    });
    expect(valid).toEqual({ ok: true, status: 200, data: { ok: true } });
    expect(events).toEqual([
      'audit:settings.updateVisitorVisibility:Blaze',
      'apply:settings.updateVisitorVisibility',
    ]);

    const statCreate = await api.handle(activeAdmin.token, {
      action: 'stats.create',
      payload: {
        id: '00000000-0000-4000-8000-000000000011',
        name: 'Parry',
        description: 'Frame reaction',
      },
    });
    expect(statCreate).toEqual({ ok: true, status: 200, data: { ok: true } });

    const memberWithEditStats = await signSession(
      {
        sub: 'Elite',
        tier: 'member',
        perms: ['edit_stats'],
        mustChangePassword: false,
        viaMasterKey: false,
      },
      SECRET,
      nowSeconds,
    );
    const axisLimitByMember = await api.handle(memberWithEditStats.token, {
      action: 'settings.updateStatAxisMax',
      payload: { statAxisMax: 10 },
    });
    expect(axisLimitByMember.ok).toBe(false);
    if (!axisLimitByMember.ok) expect(axisLimitByMember.status).toBe(403);

    const eventsBeforeRead = events.length;
    const readPanel = await api.handle(activeAdmin.token, { action: 'admin.readPanelData' });
    expect(readPanel.ok).toBe(true);
    expect(events.length).toBe(eventsBeforeRead + 1);
    expect(events.at(-1)).toBe('read:admin.readPanelData');
  });
});
