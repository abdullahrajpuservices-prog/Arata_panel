import { useState, type FormEvent } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ArrowDown, ArrowUp, Edit3, GripVertical, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import {
  ALL_PERMISSIONS,
  ROLE_ICON_NAMES,
  roleColorSchema,
  roleNameSchema,
  type Permission,
  type Role,
  type RoleIconName,
} from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { Chip } from '@/components/ui/Chip.tsx';
import { Dialog } from '@/components/ui/Dialog.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { RoleIcon } from '@/components/ui/RoleIcon.tsx';
import { Select } from '@/components/ui/Select.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useSession } from '@/features/auth/session-store.ts';
import {
  readableRoleColor,
  useAdminActionMutation,
  usePanelData,
} from '@/features/shared/usePanelData.ts';

const SWATCH_COLORS = [
  '#FFC400',
  '#E3151A',
  '#FF4A4D',
  '#F2EFE8',
  '#C9C9CE',
  '#9A9AA4',
  '#9E0F13',
] as const;

const PERMISSION_LABELS: Readonly<Record<Permission, string>> = {
  edit_members: 'Edit Members',
  edit_stats: 'Edit Stats',
  edit_results: 'Edit Results & Wars',
  manage_roles: 'Manage Roles',
  manage_quizzes: 'Manage Quizzes',
  view_logs: 'View Audit Logs',
};

interface SortableRoleRowProps {
  role: Role;
  index: number;
  total: number;
  memberCount: number;
  isAdmin: boolean;
  onMove: (index: number, delta: -1 | 1) => void;
  onEdit: (role: Role) => void;
  onDeleteRequest: (role: Role) => void;
}

function SortableRoleRow({
  role,
  index,
  total,
  memberCount,
  isAdmin,
  onMove,
  onEdit,
  onDeleteRequest,
}: SortableRoleRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: role.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`role-row-${role.name}`}
      className="clip-corners clip-corners-sm flex flex-wrap items-center justify-between gap-3 border-2 border-ink bg-charcoal px-4 py-3"
    >
      <div className="flex min-w-0 items-center gap-3">
        {isAdmin ? (
          <button
            type="button"
            aria-label={`Drag ${role.name} priority`}
            className="flex min-h-[44px] min-w-[44px] cursor-grab items-center justify-center border border-ash/30 bg-slate text-ash hover:text-gold"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}

        <span
          className="clip-corners clip-corners-sm flex h-10 w-10 shrink-0 items-center justify-center border-2 bg-ink"
          style={{ borderColor: readableRoleColor(role.color) }}
        >
          <RoleIcon icon={role.icon} color={readableRoleColor(role.color)} className="h-5 w-5" />
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-2xl uppercase" style={{ color: readableRoleColor(role.color) }}>
              {role.name}
            </h2>
            <Badge variant="outline">
              <span className="tabular">Tier {index + 1}</span>
            </Badge>
            <Badge variant="neutral">
              <span className="tabular">{memberCount} Members</span>
            </Badge>
          </div>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {role.permissions.length === 0 ? (
              <span className="text-xs text-ash/80">Standard display role</span>
            ) : (
              role.permissions.map((perm) => (
                <span
                  key={perm}
                  className="border border-ash/30 bg-slate px-2 py-0.5 text-[11px] font-semibold text-ash uppercase"
                >
                  {PERMISSION_LABELS[perm]}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {isAdmin ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <IconButton
            label={`Move ${role.name} up`}
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
          >
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            label={`Move ${role.name} down`}
            disabled={index >= total - 1}
            onClick={() => onMove(index, 1)}
          >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Edit ${role.name}`} onClick={() => onEdit(role)}>
            <Edit3 className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <IconButton
            label={`Delete ${role.name}`}
            variant="crimson"
            onClick={() => onDeleteRequest(role)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}

export function RolesPage() {
  const session = useSession();
  const isAdmin = session?.claims.tier === 'admin' && !session.claims.mustChangePassword;
  const panelQuery = usePanelData();
  const actionMutation = useAdminActionMutation();
  const pushToast = useToastStore((state) => state.push);
  const sensors = useSensors(useSensor(PointerSensor));

  const [formOpen, setFormOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [deletingRole, setDeletingRole] = useState<Role | null>(null);
  const [reassignRoleId, setReassignRoleId] = useState<string>('none');

  const data = panelQuery.data;

  if (panelQuery.isLoading) {
    return (
      <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-sm text-ash">
        Loading clan role hierarchy...
      </div>
    );
  }

  if (!data) {
    return <EmptyState title="Roles Unavailable" description="Unable to load clan roles." />;
  }

  if (!isAdmin && !data.settings.visitorVisibility.roster) {
    return (
      <EmptyState
        title="Roles Are Private"
        description="The clan admin has restricted public hierarchy visibility."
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

  const roleList = data.roles;

  function countHolders(roleId: string): number {
    return data ? data.members.filter((m) => m.roleIds.includes(roleId)).length : 0;
  }

  async function persistOrder(nextRoles: readonly Role[]) {
    await actionMutation.mutateAsync({
      action: 'roles.reorder',
      payload: { roleIds: nextRoles.map((r) => r.id) },
    });
    pushToast('Role hierarchy updated', 'success');
  }

  async function handleDragEnd(event: DragEndEvent) {
    if (!isAdmin || !event.over || event.active.id === event.over.id) return;
    const oldIndex = roleList.findIndex((r) => r.id === event.active.id);
    const newIndex = roleList.findIndex((r) => r.id === event.over?.id);
    if (oldIndex < 0 || newIndex < 0) return;
    await persistOrder(arrayMove(roleList, oldIndex, newIndex));
  }

  async function handleMove(index: number, delta: -1 | 1) {
    if (!isAdmin) return;
    const target = index + delta;
    if (target < 0 || target >= roleList.length) return;
    await persistOrder(arrayMove(roleList, index, target));
  }

  const deletingHolderCount = deletingRole ? countHolders(deletingRole.id) : 0;
  const reassignmentTargets = deletingRole ? roleList.filter((r) => r.id !== deletingRole.id) : [];

  return (
    <div className="space-y-6">
      <section className="crimson-offset">
        <div className="clip-corners flex flex-wrap items-center justify-between gap-4 border-2 border-ink bg-charcoal p-5 sm:p-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="crimson">Discord-Style Hierarchy</Badge>
              <Badge variant="outline">
                <span className="tabular">{roleList.length} Roles</span>
              </Badge>
            </div>
            <h1 className="text-4xl text-bone sm:text-5xl">ROLES &amp; PERMISSIONS</h1>
            <p className="m-0 text-sm text-ash">
              Top-to-bottom order determines each member&apos;s primary rank group across the panel.
            </p>
          </div>

          {isAdmin ? (
            <Button
              size="sm"
              leadingIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingRole(null);
                setFormOpen(true);
              }}
            >
              Create Role
            </Button>
          ) : null}
        </div>
      </section>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={roleList.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2.5">
            {roleList.map((role, index) => (
              <SortableRoleRow
                key={role.id}
                role={role}
                index={index}
                total={roleList.length}
                memberCount={countHolders(role.id)}
                isAdmin={isAdmin}
                onMove={handleMove}
                onEdit={(target) => {
                  setEditingRole(target);
                  setFormOpen(true);
                }}
                onDeleteRequest={(target) => {
                  setDeletingRole(target);
                  setReassignRoleId('none');
                }}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingRole ? `Edit ${editingRole.name}` : 'Create Role'}
      >
        <RoleFormBody
          key={editingRole?.id ?? 'new-role'}
          editingRole={editingRole}
          submitting={actionMutation.isPending}
          onClose={() => setFormOpen(false)}
          onSave={async (values) => {
            if (editingRole) {
              await actionMutation.mutateAsync({
                action: 'roles.update',
                payload: { id: editingRole.id, ...values },
              });
              pushToast(`Updated role ${values.name}`, 'success');
            } else {
              await actionMutation.mutateAsync({
                action: 'roles.create',
                payload: { id: crypto.randomUUID(), ...values },
              });
              pushToast(`Created role ${values.name}`, 'success');
            }
            setFormOpen(false);
          }}
        />
      </Dialog>

      <Dialog
        open={deletingRole !== null}
        onClose={() => setDeletingRole(null)}
        title="Delete Role"
      >
        {deletingRole ? (
          <div className="space-y-4">
            <p className="m-0 text-sm text-ash">
              {deletingHolderCount > 0
                ? `${deletingHolderCount} member(s) hold "${deletingRole.name}". Pick a replacement role or clear the role assignment before deleting.`
                : `Delete "${deletingRole.name}" permanently from the hierarchy?`}
            </p>

            {deletingHolderCount > 0 ? (
              <Select
                label="Reassign Members To"
                value={reassignRoleId}
                onChange={setReassignRoleId}
                options={[
                  { value: 'none', label: 'Remove role without replacing' },
                  ...reassignmentTargets.map((r) => ({ value: r.id, label: r.name })),
                ]}
              />
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setDeletingRole(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={async () => {
                  const target = deletingRole;
                  setDeletingRole(null);
                  await actionMutation.mutateAsync({
                    action: 'roles.delete',
                    payload: {
                      id: target.id,
                      reassignToRoleId: reassignRoleId === 'none' ? null : reassignRoleId,
                    },
                  });
                  pushToast(`Deleted role ${target.name}`, 'info');
                }}
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

interface RoleFormBodyProps {
  editingRole: Role | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (values: {
    name: string;
    color: string;
    icon: RoleIconName;
    permissions: Permission[];
  }) => Promise<void>;
}

function RoleFormBody({ editingRole, submitting, onClose, onSave }: RoleFormBodyProps) {
  const [name, setName] = useState(editingRole?.name ?? '');
  const [color, setColor] = useState(editingRole?.color ?? '#E3151A');
  const [icon, setIcon] = useState<RoleIconName>(editingRole?.icon ?? 'shield');
  const [permissions, setPermissions] = useState<Permission[]>(editingRole?.permissions ?? []);
  const [error, setError] = useState<string | undefined>(undefined);

  function togglePerm(perm: Permission) {
    setPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    const parsedName = roleNameSchema.safeParse(name);
    if (!parsedName.success) {
      setError(parsedName.error.issues[0]?.message ?? 'Invalid role name');
      return;
    }
    const parsedColor = roleColorSchema.safeParse(color);
    if (!parsedColor.success) {
      setError(parsedColor.error.issues[0]?.message ?? 'Invalid color hex');
      return;
    }
    await onSave({ name: parsedName.data, color: parsedColor.data, icon, permissions });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {error ? (
        <div
          role="alert"
          className="clip-corners clip-corners-sm border-2 border-crimson bg-ink px-3.5 py-2 text-xs font-semibold text-crimson-text"
        >
          {error}
        </div>
      ) : null}

      <Field
        label="Role Name"
        name="roleName"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="e.g. Strategist"
        maxLength={32}
        required
      />

      <div className="space-y-2">
        <Field
          label="Hex Color"
          name="roleColor"
          value={color}
          onChange={(event) => setColor(event.target.value)}
          placeholder="#E3151A"
          maxLength={7}
          required
        />
        <div className="flex flex-wrap gap-2">
          {SWATCH_COLORS.map((swatch) => (
            <button
              key={swatch}
              type="button"
              onClick={() => setColor(swatch)}
              aria-label={`Select color ${swatch}`}
              style={{ backgroundColor: swatch }}
              className="h-9 w-9 cursor-pointer border-2 border-bone/70"
            />
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Role Icon
        </span>
        <div className="flex flex-wrap gap-1.5">
          {ROLE_ICON_NAMES.map((candidate) => (
            <Chip key={candidate} active={icon === candidate} onClick={() => setIcon(candidate)}>
              <RoleIcon icon={candidate} color={color} className="h-4 w-4" />
              <span>{candidate}</span>
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <span className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Permissions
        </span>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {ALL_PERMISSIONS.map((perm) => (
            <label
              key={perm}
              className="flex min-h-[44px] cursor-pointer items-center gap-2 border border-ink bg-slate px-3 py-1.5 text-xs font-semibold text-bone"
            >
              <input
                type="checkbox"
                checked={permissions.includes(perm)}
                onChange={() => togglePerm(perm)}
                className="h-4 w-4 accent-crimson"
              />
              <span>{PERMISSION_LABELS[perm]}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : editingRole ? 'Save Role' : 'Create Role'}
        </Button>
      </div>
    </form>
  );
}
