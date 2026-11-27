import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, Eye, EyeOff, FileCheck2, KeyRound, ShieldAlert, Upload } from 'lucide-react';
import { Link } from 'react-router';
import {
  newPasswordSchema,
  PASSWORD_MIN_LENGTH,
  STAT_ABSOLUTE_MAX_AXES,
  STAT_MIN_AXES,
  type BackupPayload,
  type VisitorVisibility,
} from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { NumberField } from '@/components/ui/NumberField.tsx';
import { Tabs, type TabItem } from '@/components/ui/Tabs.tsx';
import { Toggle } from '@/components/ui/Toggle.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useDataLayer } from '@/data/data-layer-context.ts';
import { setSession, useSession } from '@/features/auth/session-store.ts';
import { useAdminActionMutation, usePanelData } from '@/features/shared/usePanelData.ts';
import {
  computeBackupDiff,
  createBackupPayload,
  parseAndVerifyBackup,
} from '@/lib/backup/index.ts';
import { downloadTextFile } from '@/lib/export/csv.ts';

type SettingsTab = 'general' | 'security' | 'audit' | 'backup';

const VISIBILITY_TOGGLES: ReadonlyArray<{
  key: keyof VisitorVisibility;
  label: string;
  description: string;
}> = [
  { key: 'roster', label: 'Roster & Roles', description: 'Show active members and rank groups' },
  { key: 'stats', label: 'Stats Charts', description: 'Allow Stats Lab public sandbox' },
  { key: 'leaderboard', label: 'Leaderboard', description: 'Show Hall of Fame rankings' },
  { key: 'results', label: 'Member Results', description: 'Show performance fields & grades' },
  { key: 'wars', label: 'War Log', description: 'Show clan match history' },
  { key: 'achievements', label: 'Achievements', description: 'Show earned clan badges' },
  {
    key: 'discordTags',
    label: 'Discord Tags (Policy)',
    description: 'Reserved for public tag flags',
  },
  { key: 'notes', label: 'Notes (Policy)', description: 'Reserved for public note flags' },
];

const AUDIT_PAGE_SIZE = 15;

function formatCooldown(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.ceil((seconds % 86_400) / 3600);
  return days > 0 ? `${days}d ${hours}h` : `${Math.max(1, hours)}h`;
}

export function SettingsPage() {
  const session = useSession();
  const dataLayer = useDataLayer();
  const pushToast = useToastStore((state) => state.push);
  const panelQuery = usePanelData();
  const actionMutation = useAdminActionMutation();

  const isAdmin = session?.claims.tier === 'admin' && !session.claims.mustChangePassword;

  const [tab, setTab] = useState<SettingsTab>('general');
  const [auditActor, setAuditActor] = useState('');
  const [auditPage, setAuditPage] = useState(0);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pwdError, setPwdError] = useState<string | undefined>(undefined);
  const [pwdSubmitting, setPwdSubmitting] = useState(false);

  const [pendingRestore, setPendingRestore] = useState<BackupPayload | null>(null);
  const [restoreError, setRestoreError] = useState<string | undefined>(undefined);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const auditQuery = useQuery({
    queryKey: ['audit-log', dataLayer.mode, auditActor, auditPage],
    enabled: Boolean(isAdmin && tab === 'audit'),
    queryFn: async () => {
      if (!session) throw new Error('Admin sign-in required');
      const result = await dataLayer.data.readAuditLog(session.token, {
        limit: AUDIT_PAGE_SIZE,
        offset: auditPage * AUDIT_PAGE_SIZE,
        ...(auditActor.trim() ? { actor: auditActor.trim() } : {}),
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
  });

  if (!isAdmin || !session) {
    return (
      <EmptyState
        title="Admin Access Required"
        description="Sign in with the custom admin password or global master key to access panel settings, audit logs, and backups."
        action={
          <Link
            to="/login"
            className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center border-2 border-ink bg-crimson-deep px-4 py-2 text-xs font-bold tracking-[0.14em] text-bone uppercase hover:bg-crimson"
          >
            Admin Sign In
          </Link>
        }
      />
    );
  }

  const data = panelQuery.data;

  const tabs: readonly TabItem<SettingsTab>[] = [
    { id: 'general', label: 'Visibility & Limits' },
    { id: 'security', label: 'Passwords (2-Key)', icon: <KeyRound className="h-4 w-4" /> },
    { id: 'audit', label: 'Audit Log', icon: <ShieldAlert className="h-4 w-4" /> },
    { id: 'backup', label: 'Backup & Restore', icon: <FileCheck2 className="h-4 w-4" /> },
  ];

  async function handlePasswordUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPwdError(undefined);
    if (!session) return;

    if (!currentPassword) {
      setPwdError('Enter your current password or global master key.');
      return;
    }
    const parsedNew = newPasswordSchema.safeParse(newPassword);
    if (!parsedNew.success) {
      setPwdError(parsedNew.error.issues[0]?.message ?? 'Invalid new password');
      return;
    }
    if (confirmPassword !== newPassword) {
      setPwdError('New passwords do not match.');
      return;
    }

    setPwdSubmitting(true);
    try {
      const result = await dataLayer.auth.changePassword(session.token, {
        currentPassword,
        newPassword: parsedNew.data,
      });
      if (!result.ok) {
        if (result.error.code === 'password_change_cooldown' && result.error.retryAfterSeconds) {
          setPwdError(
            `${result.error.message}. Try again in ${formatCooldown(result.error.retryAfterSeconds)} or authorize with the Global Master Key.`,
          );
        } else {
          setPwdError(result.error.message);
        }
        return;
      }

      setSession(result.value);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      pushToast('Custom admin password updated', 'success');
    } finally {
      setPwdSubmitting(false);
    }
  }

  async function handleExportBackup() {
    if (!data) return;
    const payload = await createBackupPayload(data);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `arata-backup-${stamp}.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
    pushToast('Exported signed SHA-256 backup JSON', 'success');
  }

  async function handleSelectBackupFile(event: ChangeEvent<HTMLInputElement>) {
    setRestoreError(undefined);
    setPendingRestore(null);
    const file = event.target.files?.[0];
    if (!file) return;
    const rawText = await file.text();
    const verified = await parseAndVerifyBackup(rawText);
    if (!verified.ok) {
      setRestoreError(verified.error);
      pushToast(verified.error, 'danger');
      return;
    }
    setPendingRestore(verified.payload);
    pushToast('Backup checksum verified — review diff below', 'success');
  }

  async function handleConfirmRestore() {
    if (!pendingRestore || !data) return;
    setConfirmRestoreOpen(false);
    const safetySnapshot = await createBackupPayload(data);
    downloadTextFile(
      `arata-pre-restore-rollback-${Date.now()}.json`,
      JSON.stringify(safetySnapshot, null, 2),
      'application/json',
    );
    await actionMutation.mutateAsync({
      action: 'backup.restore',
      payload: { data: pendingRestore.data },
    });
    setPendingRestore(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    pushToast('Backup restored (pre-restore snapshot saved)', 'success');
  }

  return (
    <div className="space-y-6">
      <section className="crimson-offset">
        <div className="clip-corners flex flex-wrap items-center justify-between gap-4 border-2 border-ink bg-charcoal p-5 sm:p-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="gold">Admin Control</Badge>
              <Badge variant="outline">Operator: {session.claims.sub}</Badge>
            </div>
            <h1 className="text-4xl text-bone sm:text-5xl">SETTINGS, SECURITY &amp; BACKUP</h1>
          </div>
        </div>
      </section>

      <Tabs label="Settings sections" items={tabs} value={tab} onChange={setTab} />

      {tab === 'general' && data ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="clip-corners space-y-3 border-2 border-ink bg-charcoal p-5">
            <h2 className="border-b-2 border-ink pb-2 text-2xl text-bone">VISITOR VISIBILITY</h2>
            {VISIBILITY_TOGGLES.map((item) => (
              <Toggle
                key={item.key}
                label={item.label}
                description={item.description}
                checked={data.settings.visitorVisibility[item.key]}
                onChange={async (checked) => {
                  await actionMutation.mutateAsync({
                    action: 'settings.updateVisitorVisibility',
                    payload: {
                      ...data.settings.visitorVisibility,
                      [item.key]: checked,
                    },
                  });
                  pushToast(`Updated ${item.label}`, 'success');
                }}
              />
            ))}
          </section>

          <section className="clip-corners space-y-4 border-2 border-ink bg-charcoal p-5">
            <h2 className="border-b-2 border-ink pb-2 text-2xl text-bone">STATS LAB LIMITS</h2>
            <p className="m-0 text-sm text-ash">
              Set the maximum number of axes assignable to a radar or chart view (minimum{' '}
              {STAT_MIN_AXES}, maximum {STAT_ABSOLUTE_MAX_AXES}).
            </p>
            <NumberField
              label="Max Selected Chart Axes"
              value={data.settings.statAxisMax}
              min={STAT_MIN_AXES}
              max={STAT_ABSOLUTE_MAX_AXES}
              step={1}
              onChange={async (val) => {
                const clamped = Math.max(
                  STAT_MIN_AXES,
                  Math.min(STAT_ABSOLUTE_MAX_AXES, Math.round(val)),
                );
                await actionMutation.mutateAsync({
                  action: 'settings.updateStatAxisMax',
                  payload: { statAxisMax: clamped },
                });
                pushToast(`Updated max axes to ${clamped}`, 'success');
              }}
            />
          </section>
        </div>
      ) : null}

      {tab === 'security' ? (
        <section className="clip-corners space-y-5 border-2 border-ink bg-charcoal p-5">
          <div className="space-y-1 border-b-2 border-ink pb-3">
            <h2 className="text-2xl text-bone">TWO-PASSWORD ADMIN SYSTEM</h2>
            <p className="m-0 text-sm text-ash">
              Both passwords are verified strictly server-side in Edge Functions: (1) the{' '}
              <strong className="text-gold">Global Master Key</strong> (`ARATA_MASTER_KEY` secret)
              for emergency owner override, and (2) your hashed{' '}
              <strong className="text-bone">Custom Admin Password</strong> (rotatable once every 3
              days unless authorized with the Global Master Key).
            </p>
          </div>

          <form onSubmit={handlePasswordUpdate} noValidate className="max-w-lg space-y-4">
            {pwdError ? (
              <div
                role="alert"
                className="border-2 border-crimson bg-ink px-4 py-2.5 text-sm font-semibold text-crimson-text"
              >
                {pwdError}
              </div>
            ) : null}

            <Field
              label="Current Password or Global Master Key"
              name="settingsCurrentPwd"
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              trailingSlot={
                <IconButton
                  label={showCurrent ? 'Hide password' : 'Show password'}
                  variant="ghost"
                  onClick={() => setShowCurrent((v) => !v)}
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </IconButton>
              }
              required
            />

            <Field
              label="New Custom Admin Password"
              name="settingsNewPwd"
              type={showNew ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              hint={`Minimum ${PASSWORD_MIN_LENGTH} characters.`}
              trailingSlot={
                <IconButton
                  label={showNew ? 'Hide password' : 'Show password'}
                  variant="ghost"
                  onClick={() => setShowNew((v) => !v)}
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </IconButton>
              }
              required
            />

            <Field
              label="Confirm New Password"
              name="settingsConfirmPwd"
              type={showNew ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />

            <Button type="submit" disabled={pwdSubmitting}>
              {pwdSubmitting ? 'Updating...' : 'Update Custom Password'}
            </Button>
          </form>
        </section>
      ) : null}

      {tab === 'audit' ? (
        <section className="clip-corners space-y-4 border-2 border-ink bg-charcoal p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl text-bone">SERVER AUDIT LOG</h2>
            <div className="w-64">
              <Field
                label="Filter by Actor"
                name="auditActorFilter"
                value={auditActor}
                onChange={(e) => {
                  setAuditActor(e.target.value);
                  setAuditPage(0);
                }}
                placeholder="Operator name..."
              />
            </div>
          </div>

          {auditQuery.isLoading ? (
            <p className="text-sm text-ash">Loading audit log...</p>
          ) : auditQuery.isError ? (
            <p role="alert" className="text-sm text-crimson-text">
              {auditQuery.error instanceof Error ? auditQuery.error.message : 'Failed to load logs'}
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b-2 border-ink text-ash uppercase">
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Actor</th>
                      <th className="py-2 pr-3">Action</th>
                      <th className="py-2 pr-3">Entity</th>
                      <th className="py-2">Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(auditQuery.data?.rows ?? []).map((row) => (
                      <tr key={row.id} className="border-b border-ink/70">
                        <td className="tabular py-2.5 pr-3 text-ash">
                          {row.createdAt.replace('T', ' ').slice(0, 19)}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="font-semibold text-bone">{row.actor}</span>
                          {row.viaMasterKey ? (
                            <span className="ml-1.5 border border-gold px-1 text-[10px] text-gold uppercase">
                              Master Key
                            </span>
                          ) : null}
                        </td>
                        <td className="tabular py-2.5 pr-3 font-semibold text-crimson-text">
                          {row.action}
                        </td>
                        <td className="py-2.5 pr-3 text-ash">{row.entity}</td>
                        <td className="tabular py-2.5 text-ash">
                          {JSON.stringify(row.summary).slice(0, 90)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between pt-2 text-xs text-ash">
                <span className="tabular">
                  Total entries: {auditQuery.data?.total ?? 0} · Page {auditPage + 1}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={auditPage === 0}
                    onClick={() => setAuditPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={(auditPage + 1) * AUDIT_PAGE_SIZE >= (auditQuery.data?.total ?? 0)}
                    onClick={() => setAuditPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </section>
      ) : null}

      {tab === 'backup' && data ? (
        <section className="clip-corners space-y-5 border-2 border-ink bg-charcoal p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-3">
            <div>
              <h2 className="text-2xl text-bone">BACKUP &amp; CHECKSUMMED RESTORE</h2>
              <p className="m-0 text-xs text-ash">
                Versioned schema v1 JSON signed with SHA-256 checksum. Restores take an automatic
                rollback download first.
              </p>
            </div>
            <Button
              size="sm"
              leadingIcon={<Download className="h-4 w-4" />}
              onClick={() => void handleExportBackup()}
            >
              Export Backup JSON
            </Button>
          </div>

          <div className="space-y-3">
            <label
              htmlFor="backup-file-upload"
              className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase"
            >
              Restore from Verified Backup File (.json)
            </label>
            <input
              ref={fileInputRef}
              id="backup-file-upload"
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleSelectBackupFile(e)}
              className="clip-corners clip-corners-sm block w-full max-w-md cursor-pointer border-2 border-ash/40 bg-slate p-2.5 text-sm text-bone"
            />

            {restoreError ? (
              <div
                role="alert"
                data-testid="backup-restore-error"
                className="border-2 border-crimson bg-ink px-4 py-2.5 text-sm font-semibold text-crimson-text"
              >
                {restoreError}
              </div>
            ) : null}
          </div>

          {pendingRestore ? (
            <div className="space-y-4 border-2 border-gold bg-ink/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-gold uppercase">
                  Checksum Verified — Diff Preview ({pendingRestore.exportedAt.slice(0, 10)})
                </span>
                <Button
                  size="sm"
                  leadingIcon={<Upload className="h-4 w-4" />}
                  onClick={() => setConfirmRestoreOpen(true)}
                >
                  Apply Backup Restore
                </Button>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {computeBackupDiff(data, pendingRestore.data).map((diff) => (
                  <div key={diff.label} className="border border-ink bg-charcoal px-3 py-2 text-xs">
                    <p className="m-0 font-semibold text-bone uppercase">{diff.label}</p>
                    <p className="tabular m-0 mt-1 text-ash">
                      Current: {diff.currentCount} -&gt; Backup:{' '}
                      <strong className="text-gold">{diff.incomingCount}</strong>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          <ConfirmDialog
            open={confirmRestoreOpen}
            title="Confirm Backup Restore"
            description="A rollback JSON of the current live database will download first, then this backup will overwrite roster, stats, roles, results, wars, and achievements."
            confirmLabel="Download Rollback & Restore"
            onCancel={() => setConfirmRestoreOpen(false)}
            onConfirm={() => void handleConfirmRestore()}
          />
        </section>
      ) : null}
    </div>
  );
}
