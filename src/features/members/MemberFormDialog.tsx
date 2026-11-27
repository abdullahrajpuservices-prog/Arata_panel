import { useState, type FormEvent } from 'react';
import {
  discordTagSchema,
  isoDateSchema,
  memberDisplayNameSchema,
  memberStatusSchema,
  memberTagSchema,
  privateNotesSchema,
  robloxUsernameSchema,
  type Member,
  type MemberPrivate,
  type MemberStatus,
  type Role,
} from '@shared/contracts.ts';
import { Button } from '@/components/ui/Button.tsx';
import { Chip } from '@/components/ui/Chip.tsx';
import { Dialog } from '@/components/ui/Dialog.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { RoleIcon } from '@/components/ui/RoleIcon.tsx';
import { Select } from '@/components/ui/Select.tsx';

export interface MemberFormValues {
  displayName: string;
  robloxUsername: string;
  status: MemberStatus;
  joinDate: string;
  tags: string[];
  roleIds: string[];
  discordTag: string | null;
  notes: string;
}

export interface MemberFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingMember: Member | null;
  editingPrivate: MemberPrivate | undefined;
  roles: readonly Role[];
  submitting: boolean;
  onSubmit: (values: MemberFormValues) => Promise<boolean>;
}

const STATUS_OPTIONS = memberStatusSchema.options.map((value) => ({
  value,
  label: value,
}));

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function MemberFormDialog({
  open,
  onClose,
  editingMember,
  editingPrivate,
  roles,
  submitting,
  onSubmit,
}: MemberFormDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingMember ? `Edit ${editingMember.displayName}` : 'Add Clan Member'}
    >
      <MemberFormBody
        key={editingMember?.id ?? 'new-member'}
        editingMember={editingMember}
        editingPrivate={editingPrivate}
        roles={roles}
        submitting={submitting}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    </Dialog>
  );
}

function MemberFormBody({
  editingMember,
  editingPrivate,
  roles,
  submitting,
  onClose,
  onSubmit,
}: Omit<MemberFormDialogProps, 'open'>) {
  const [displayName, setDisplayName] = useState(editingMember?.displayName ?? '');
  const [robloxUsername, setRobloxUsername] = useState(editingMember?.robloxUsername ?? '');
  const [status, setStatus] = useState<MemberStatus>(editingMember?.status ?? 'Active');
  const [joinDate, setJoinDate] = useState(editingMember?.joinDate ?? todayIsoDate());
  const [tagsText, setTagsText] = useState((editingMember?.tags ?? []).join(', '));
  const [roleIds, setRoleIds] = useState<string[]>(editingMember?.roleIds ?? []);
  const [discordTag, setDiscordTag] = useState(editingPrivate?.discordTag ?? '');
  const [notes, setNotes] = useState(editingPrivate?.notes ?? '');
  const [formError, setFormError] = useState<string | undefined>(undefined);

  function toggleRole(roleId: string) {
    setRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId],
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);

    const parsedName = memberDisplayNameSchema.safeParse(displayName);
    if (!parsedName.success) {
      setFormError(parsedName.error.issues[0]?.message ?? 'Invalid display name');
      return;
    }

    const parsedRoblox = robloxUsernameSchema.safeParse(robloxUsername);
    if (!parsedRoblox.success) {
      setFormError(parsedRoblox.error.issues[0]?.message ?? 'Invalid Roblox username');
      return;
    }

    const parsedDate = isoDateSchema.safeParse(joinDate);
    if (!parsedDate.success) {
      setFormError(parsedDate.error.issues[0]?.message ?? 'Invalid join date');
      return;
    }

    const rawTags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const parsedTags: string[] = [];
    for (const rawTag of rawTags) {
      const checked = memberTagSchema.safeParse(rawTag);
      if (!checked.success) {
        setFormError(checked.error.issues[0]?.message ?? 'Invalid tag format');
        return;
      }
      if (!parsedTags.includes(checked.data)) parsedTags.push(checked.data);
    }

    const parsedDiscord = discordTagSchema.safeParse(discordTag);
    if (!parsedDiscord.success) {
      setFormError(parsedDiscord.error.issues[0]?.message ?? 'Invalid Discord tag');
      return;
    }

    const parsedNotes = privateNotesSchema.safeParse(notes);
    if (!parsedNotes.success) {
      setFormError(parsedNotes.error.issues[0]?.message ?? 'Invalid private notes');
      return;
    }

    const ok = await onSubmit({
      displayName: parsedName.data,
      robloxUsername: parsedRoblox.data,
      status,
      joinDate: parsedDate.data,
      tags: parsedTags,
      roleIds,
      discordTag: parsedDiscord.data.length > 0 ? parsedDiscord.data : null,
      notes: parsedNotes.data,
    });
    if (ok) onClose();
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="max-h-[72dvh] space-y-4 overflow-y-auto pr-1"
    >
      {formError ? (
        <div
          role="alert"
          className="clip-corners clip-corners-sm border-2 border-crimson bg-ink px-3.5 py-2.5 text-xs font-semibold text-crimson-text"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Display Name"
          name="memberDisplayName"
          value={displayName}
          onChange={(event) => setDisplayName(event.target.value)}
          placeholder="e.g. Kuroda"
          maxLength={40}
          required
        />
        <Field
          label="Roblox Username"
          name="memberRobloxUsername"
          value={robloxUsername}
          onChange={(event) => setRobloxUsername(event.target.value)}
          placeholder="e.g. Kuroda_Ishin"
          maxLength={20}
          required
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Status"
          options={STATUS_OPTIONS}
          value={status}
          onChange={(next) => {
            const parsed = memberStatusSchema.safeParse(next);
            if (parsed.success) setStatus(parsed.data);
          }}
        />
        <Field
          label="Join Date"
          name="memberJoinDate"
          type="date"
          value={joinDate}
          onChange={(event) => setJoinDate(event.target.value)}
          required
        />
      </div>

      <Field
        label="Tags (comma-separated)"
        name="memberTags"
        value={tagsText}
        onChange={(event) => setTagsText(event.target.value)}
        placeholder="Duelist, Shotcaller"
      />

      <div className="space-y-2">
        <span className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Assigned Roles
        </span>
        <div className="flex flex-wrap gap-2">
          {roles.map((role) => (
            <Chip
              key={role.id}
              active={roleIds.includes(role.id)}
              onClick={() => toggleRole(role.id)}
            >
              <RoleIcon icon={role.icon} color={role.color} className="h-3.5 w-3.5" />
              <span>{role.name}</span>
            </Chip>
          ))}
        </div>
      </div>

      <div className="space-y-3 border-t-2 border-ink pt-3">
        <span className="block text-xs font-semibold tracking-[0.14em] text-gold uppercase">
          Admin-Only Private Fields (Hidden from Visitors)
        </span>
        <Field
          label="Discord Tag"
          name="memberDiscordTag"
          value={discordTag}
          onChange={(event) => setDiscordTag(event.target.value)}
          placeholder="e.g. kuroda#0001"
          maxLength={64}
        />
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="member-private-notes"
            className="text-xs font-semibold tracking-[0.14em] text-ash uppercase"
          >
            Private Officer Notes
          </label>
          <textarea
            id="member-private-notes"
            name="memberPrivateNotes"
            rows={3}
            maxLength={4000}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Internal evaluation notes (never sent to visitor endpoints)"
            className="clip-corners clip-corners-sm w-full border-2 border-ash/35 bg-slate px-3.5 py-2 text-sm text-bone placeholder:text-ash/50 focus:border-gold focus:outline-none"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : editingMember ? 'Save Member' : 'Create Member'}
        </Button>
      </div>
    </form>
  );
}
