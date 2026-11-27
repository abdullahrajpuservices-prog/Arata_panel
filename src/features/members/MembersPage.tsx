import { useEffect, useMemo, useState } from 'react';
import { Download, Plus, RotateCcw, Search, Trash2, UserCheck, Users } from 'lucide-react';
import { Link } from 'react-router';
import {
  memberStatusSchema,
  type Member,
  type MemberStatus,
  type Role,
} from '@shared/contracts.ts';
import { Badge, type BadgeVariant } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { MemberCrest } from '@/components/ui/MemberCrest.tsx';
import { RoleIcon } from '@/components/ui/RoleIcon.tsx';
import { Select } from '@/components/ui/Select.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useSession } from '@/features/auth/session-store.ts';
import {
  getAvailablePeriods,
  getHighestRole,
  getMemberRoles,
  readableRoleColor,
  useAdminActionMutation,
  usePanelData,
} from '@/features/shared/usePanelData.ts';
import { buildCsvContent, downloadTextFile } from '@/lib/export/csv.ts';
import { computeMemberGrade, gradeBadgeVariant } from '@/lib/grading/index.ts';
import { MemberFormDialog, type MemberFormValues } from './MemberFormDialog.tsx';

type SortMode = 'hierarchy' | 'name' | 'grade' | 'joinDate';

const PAGE_STEP = 60;

const STATUS_BADGE: Readonly<Record<MemberStatus, BadgeVariant>> = {
  Active: 'crimson',
  Trial: 'gold',
  Inactive: 'neutral',
  Retired: 'outline',
};

export function MembersPage() {
  const session = useSession();
  const isAdmin = session?.claims.tier === 'admin' && !session.claims.mustChangePassword;
  const panelQuery = usePanelData();
  const actionMutation = useAdminActionMutation();
  const pushToast = useToastStore((state) => state.push);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [sortMode, setSortMode] = useState<SortMode>('hierarchy');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [bulkStatus, setBulkStatus] = useState<MemberStatus>('Active');
  const [bulkRoleId, setBulkRoleId] = useState('');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [undoState, setUndoState] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    if (!undoState) return;
    const timer = window.setTimeout(() => setUndoState(null), 10_000);
    return () => window.clearTimeout(timer);
  }, [undoState]);

  const data = panelQuery.data;

  const roleById = useMemo(
    () => new Map((data?.roles ?? []).map((role) => [role.id, role])),
    [data?.roles],
  );

  const privateByMemberId = useMemo(
    () => new Map((data?.memberPrivate ?? []).map((item) => [item.memberId, item])),
    [data?.memberPrivate],
  );

  const latestPeriod = useMemo(
    () => getAvailablePeriods(data?.results ?? [])[0] ?? '2026-W48',
    [data?.results],
  );

  const memberGrades = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeMemberGrade>>();
    if (!data) return map;
    for (const member of data.members) {
      const entries = data.results.filter(
        (entry) => entry.memberId === member.id && entry.periodKey === latestPeriod,
      );
      map.set(member.id, computeMemberGrade(data.resultFields, entries, data.gradeBands));
    }
    return map;
  }, [data, latestPeriod]);

  const allTags = useMemo(() => {
    const tags = new Set<string>();
    for (const member of data?.members ?? []) {
      for (const tag of member.tags) tags.add(tag);
    }
    return Array.from(tags).sort((a, b) => a.localeCompare(b));
  }, [data?.members]);

  const filteredMembers = useMemo(() => {
    if (!data) return [];
    const term = search.trim().toLowerCase();
    const matched = data.members.filter((member) => {
      if (member.deletedAt !== null) return false;
      if (statusFilter !== 'all' && member.status !== statusFilter) return false;
      if (roleFilter !== 'all' && !member.roleIds.includes(roleFilter)) return false;
      if (tagFilter !== 'all' && !member.tags.includes(tagFilter)) return false;
      if (term) {
        const hay =
          `${member.displayName} ${member.robloxUsername} ${member.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      return true;
    });

    return [...matched].sort((a, b) => {
      if (sortMode === 'name') return a.displayName.localeCompare(b.displayName);
      if (sortMode === 'joinDate') return b.joinDate.localeCompare(a.joinDate);
      if (sortMode === 'grade') {
        const scoreA = memberGrades.get(a.id)?.score ?? -1;
        const scoreB = memberGrades.get(b.id)?.score ?? -1;
        return scoreB - scoreA || a.displayName.localeCompare(b.displayName);
      }
      const posA = getHighestRole(a, roleById)?.position ?? Number.MAX_SAFE_INTEGER;
      const posB = getHighestRole(b, roleById)?.position ?? Number.MAX_SAFE_INTEGER;
      return posA - posB || a.displayName.localeCompare(b.displayName);
    });
  }, [data, search, roleFilter, statusFilter, tagFilter, sortMode, roleById, memberGrades]);

  const visibleMembers = useMemo(
    () => filteredMembers.slice(0, visibleLimit),
    [filteredMembers, visibleLimit],
  );

  const groupedMembers = useMemo(() => {
    const groups: Array<{ key: string; role: Role | null; members: Member[] }> = [];
    const bucketMap = new Map<string, Member[]>();

    for (const member of visibleMembers) {
      const topRole = getHighestRole(member, roleById);
      const key = topRole?.id ?? 'unassigned';
      const bucket = bucketMap.get(key) ?? [];
      bucket.push(member);
      bucketMap.set(key, bucket);
    }

    for (const role of data?.roles ?? []) {
      const list = bucketMap.get(role.id);
      if (list && list.length > 0) {
        groups.push({ key: role.id, role, members: list });
        bucketMap.delete(role.id);
      }
    }

    const unassigned = bucketMap.get('unassigned');
    if (unassigned && unassigned.length > 0) {
      groups.push({ key: 'unassigned', role: null, members: unassigned });
    }

    return groups;
  }, [visibleMembers, roleById, data?.roles]);

  if (panelQuery.isLoading) {
    return (
      <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-sm text-ash">
        Loading clan roster...
      </div>
    );
  }

  if (panelQuery.isError || !data) {
    return (
      <EmptyState
        title="Roster Unavailable"
        description={
          panelQuery.error instanceof Error
            ? panelQuery.error.message
            : 'Unable to load clan roster.'
        }
      />
    );
  }

  if (!isAdmin && !data.settings.visitorVisibility.roster) {
    return (
      <EmptyState
        title="Roster Is Private"
        description="The clan admin has restricted public roster visibility."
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

  const activeBulkRoleId = bulkRoleId || data.roles[0]?.id || '';

  async function handleSaveMember(values: MemberFormValues): Promise<boolean> {
    try {
      if (editingMember) {
        await actionMutation.mutateAsync({
          action: 'members.update',
          payload: { id: editingMember.id, ...values },
        });
        pushToast(`Updated ${values.displayName}`, 'success');
      } else {
        await actionMutation.mutateAsync({
          action: 'members.create',
          payload: { id: crypto.randomUUID(), ...values },
        });
        pushToast(`Added ${values.displayName} to roster`, 'success');
      }
      return true;
    } catch {
      return false;
    }
  }

  async function handleSoftDelete(member: Member) {
    await actionMutation.mutateAsync({
      action: 'members.softDelete',
      payload: { id: member.id },
    });
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(member.id);
      return next;
    });
    setUndoState({ id: member.id, name: member.displayName });
    pushToast(`Removed ${member.displayName} (10s to undo)`, 'info');
  }

  async function handleUndoDelete() {
    if (!undoState) return;
    const target = undoState;
    setUndoState(null);
    await actionMutation.mutateAsync({
      action: 'members.restore',
      payload: { id: target.id },
    });
    pushToast(`Restored ${target.name}`, 'success');
  }

  function handleExportCsv() {
    const headers = ['Display Name', 'Roblox Username', 'Status', 'Join Date', 'Top Role', 'Tags'];
    if (isAdmin && data?.resultFields.length) headers.push(`Grade (${latestPeriod})`);

    const rows = filteredMembers.map((member) => {
      const topRole = getHighestRole(member, roleById)?.name ?? 'Unassigned';
      const base: Array<string | number> = [
        member.displayName,
        member.robloxUsername,
        member.status,
        member.joinDate,
        topRole,
        member.tags.join('; '),
      ];
      if (isAdmin && data?.resultFields.length) {
        const g = memberGrades.get(member.id);
        base.push(g?.score !== null && g?.grade ? `${g.grade} (${g.score}%)` : 'No data');
      }
      return base;
    });

    downloadTextFile('arata-members.csv', buildCsvContent(headers, rows), 'text/csv;charset=utf-8');
    pushToast(`Exported ${filteredMembers.length} members to CSV`, 'success');
  }

  function toggleSelected(memberId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) next.delete(memberId);
      else next.add(memberId);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <section className="crimson-offset">
        <div className="clip-corners border-2 border-ink bg-charcoal p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="crimson">Clan Roster</Badge>
                <Badge variant="outline">
                  <span className="tabular">{filteredMembers.length} Members</span>
                </Badge>
              </div>
              <h1 className="text-4xl text-bone sm:text-5xl">MEMBERS &amp; DOSSIERS</h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<Download className="h-4 w-4" />}
                onClick={handleExportCsv}
              >
                Export CSV
              </Button>
              {isAdmin ? (
                <Button
                  size="sm"
                  leadingIcon={<Plus className="h-4 w-4" />}
                  onClick={() => {
                    setEditingMember(null);
                    setDialogOpen(true);
                  }}
                >
                  Add Member
                </Button>
              ) : null}
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              label="Search Roster"
              name="rosterSearch"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name, Roblox user, tag..."
              trailingSlot={<Search className="mr-2 h-4 w-4 text-ash" aria-hidden="true" />}
            />
            <Select
              label="Role Filter"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'all', label: 'All Roles' },
                ...data.roles.map((role) => ({ value: role.id, label: role.name })),
              ]}
            />
            <Select
              label="Status Filter"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All Statuses' },
                ...memberStatusSchema.options.map((s) => ({ value: s, label: s })),
              ]}
            />
            <div className="grid grid-cols-2 gap-2">
              <Select
                label="Tag"
                value={tagFilter}
                onChange={setTagFilter}
                options={[
                  { value: 'all', label: 'All Tags' },
                  ...allTags.map((tag) => ({ value: tag, label: tag })),
                ]}
              />
              <Select
                label="Sort"
                value={sortMode}
                onChange={(value) => setSortMode(value as SortMode)}
                options={[
                  { value: 'hierarchy', label: 'Hierarchy' },
                  { value: 'name', label: 'Name' },
                  { value: 'grade', label: 'Grade' },
                  { value: 'joinDate', label: 'Newest' },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {undoState ? (
        <div
          role="status"
          className="clip-corners clip-corners-sm flex flex-wrap items-center justify-between gap-3 border-2 border-gold bg-charcoal px-4 py-3"
        >
          <span className="text-sm font-semibold text-bone">
            Removed <strong className="text-gold">{undoState.name}</strong> from the roster.
          </span>
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<RotateCcw className="h-4 w-4" />}
            onClick={() => void handleUndoDelete()}
          >
            Undo Remove
          </Button>
        </div>
      ) : null}

      {isAdmin && selectedIds.size > 0 ? (
        <section
          aria-label="Bulk member actions"
          className="clip-corners clip-corners-sm flex flex-wrap items-end gap-3 border-2 border-gold bg-slate px-4 py-3"
        >
          <Badge variant="gold">
            <span className="tabular">{selectedIds.size} Selected</span>
          </Badge>

          <Select
            label="Bulk Status"
            value={bulkStatus}
            onChange={(next) => {
              const parsed = memberStatusSchema.safeParse(next);
              if (parsed.success) setBulkStatus(parsed.data);
            }}
            options={memberStatusSchema.options.map((s) => ({ value: s, label: s }))}
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              await actionMutation.mutateAsync({
                action: 'members.bulkStatus',
                payload: { memberIds: [...selectedIds], status: bulkStatus },
              });
              setSelectedIds(new Set());
              pushToast(`Updated status to ${bulkStatus}`, 'success');
            }}
          >
            Apply Status
          </Button>

          {activeBulkRoleId ? (
            <>
              <Select
                label="Bulk Role"
                value={activeBulkRoleId}
                onChange={setBulkRoleId}
                options={data.roles.map((r) => ({ value: r.id, label: r.name }))}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await actionMutation.mutateAsync({
                    action: 'members.bulkRole',
                    payload: {
                      memberIds: [...selectedIds],
                      roleId: activeBulkRoleId,
                      operation: 'add',
                    },
                  });
                  pushToast('Role assigned to selected members', 'success');
                }}
              >
                Add Role
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={async () => {
                  await actionMutation.mutateAsync({
                    action: 'members.bulkRole',
                    payload: {
                      memberIds: [...selectedIds],
                      roleId: activeBulkRoleId,
                      operation: 'remove',
                    },
                  });
                  pushToast('Role removed from selected members', 'info');
                }}
              >
                Remove Role
              </Button>
            </>
          ) : null}

          <Button variant="ghost" size="sm" onClick={() => setSelectedIds(new Set())}>
            Clear
          </Button>
        </section>
      ) : null}

      {filteredMembers.length === 0 ? (
        <EmptyState
          title="No Matching Members"
          description="Try clearing your search or filters, or add a new clan member."
        />
      ) : (
        <div className="space-y-6">
          {groupedMembers.map((group) => (
            <section
              key={group.key}
              aria-label={`Role group ${group.role?.name ?? 'Unassigned'}`}
              className="space-y-3"
            >
              <div className="flex items-center justify-between border-b-2 border-ink pb-2">
                <div className="flex items-center gap-2.5">
                  {group.role ? (
                    <RoleIcon
                      icon={group.role.icon}
                      color={readableRoleColor(group.role.color)}
                      className="h-5 w-5"
                    />
                  ) : (
                    <Users className="h-5 w-5 text-ash" aria-hidden="true" />
                  )}
                  <h2
                    className="text-2xl tracking-wider uppercase"
                    style={group.role ? { color: readableRoleColor(group.role.color) } : undefined}
                  >
                    {group.role?.name ?? 'Unassigned'}
                  </h2>
                </div>
                <span className="tabular text-xs font-semibold text-ash uppercase">
                  {group.members.length}
                </span>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {group.members.map((member) => {
                  const roles = getMemberRoles(member, roleById);
                  const topColor = roles[0]?.color ?? '#E3151A';
                  const computedGrade = memberGrades.get(member.id);
                  const checked = selectedIds.has(member.id);
                  const priv = isAdmin ? privateByMemberId.get(member.id) : undefined;

                  return (
                    <article
                      key={member.id}
                      className="clip-corners clip-corners-sm flex flex-col justify-between gap-3 border-2 border-ink bg-charcoal p-4 hover:border-ash/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {isAdmin ? (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSelected(member.id)}
                              aria-label={`Select ${member.displayName}`}
                              className="h-5 w-5 shrink-0 cursor-pointer accent-crimson"
                            />
                          ) : null}
                          <MemberCrest name={member.displayName} accentColor={topColor} />
                          <div className="min-w-0">
                            <Link
                              to={`/panel/members/${member.id}`}
                              className="block truncate font-display text-2xl text-bone uppercase hover:text-gold"
                            >
                              {member.displayName}
                            </Link>
                            <p className="tabular m-0 truncate text-xs text-ash">
                              @{member.robloxUsername} · Joined {member.joinDate}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <Badge variant={STATUS_BADGE[member.status]}>{member.status}</Badge>
                          {computedGrade?.grade && computedGrade.score !== null ? (
                            <Badge variant={gradeBadgeVariant(computedGrade.grade)}>
                              <span className="tabular">
                                {computedGrade.grade} {computedGrade.score}%
                              </span>
                            </Badge>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {roles.map((role) => (
                          <span
                            key={role.id}
                            style={{
                              borderColor: readableRoleColor(role.color),
                              color: readableRoleColor(role.color),
                            }}
                            className="clip-corners clip-corners-sm inline-flex items-center gap-1 border bg-ink px-2 py-0.5 text-[11px] font-semibold uppercase"
                          >
                            <RoleIcon
                              icon={role.icon}
                              color={readableRoleColor(role.color)}
                              className="h-3 w-3"
                            />
                            <span>{role.name}</span>
                          </span>
                        ))}
                        {member.tags.map((tag) => (
                          <span
                            key={tag}
                            className="border border-ash/30 bg-slate px-2 py-0.5 text-[11px] text-ash"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {isAdmin && priv?.discordTag ? (
                        <p className="tabular m-0 text-xs text-gold">Discord: {priv.discordTag}</p>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink pt-2.5">
                        <Link
                          to={`/panel/members/${member.id}`}
                          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold tracking-[0.14em] text-crimson-text uppercase hover:text-gold"
                        >
                          <UserCheck className="h-4 w-4" aria-hidden="true" />
                          <span>Open Dossier</span>
                        </Link>

                        {isAdmin ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setEditingMember(member);
                                setDialogOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                            <IconButton
                              label={`Remove ${member.displayName}`}
                              variant="crimson"
                              onClick={() => void handleSoftDelete(member)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </IconButton>
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}

          {filteredMembers.length > visibleMembers.length ? (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                onClick={() => setVisibleLimit((prev) => prev + PAGE_STEP)}
              >
                Load More ({filteredMembers.length - visibleMembers.length} remaining)
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <MemberFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        editingMember={editingMember}
        editingPrivate={editingMember ? privateByMemberId.get(editingMember.id) : undefined}
        roles={data.roles}
        submitting={actionMutation.isPending}
        onSubmit={handleSaveMember}
      />
    </div>
  );
}
