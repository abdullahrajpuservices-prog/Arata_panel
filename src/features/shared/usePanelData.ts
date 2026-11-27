import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminAction, Member, Role } from '@shared/contracts.ts';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useDataLayer } from '@/data/data-layer-context.ts';
import { useSession } from '@/features/auth/session-store.ts';

export function usePanelData() {
  const dataLayer = useDataLayer();
  const session = useSession();
  const adminToken =
    session && session.claims.tier === 'admin' && !session.claims.mustChangePassword
      ? session.token
      : undefined;

  return useQuery({
    queryKey: ['panel-data', dataLayer.mode, Boolean(adminToken)],
    queryFn: async () => {
      const result = await dataLayer.data.readPanelData(adminToken);
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
  });
}

export function useAdminActionMutation(successMessage?: string) {
  const dataLayer = useDataLayer();
  const session = useSession();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((state) => state.push);

  return useMutation({
    mutationFn: async (action: AdminAction) => {
      if (!session || session.claims.tier !== 'admin') {
        throw new Error('Admin sign-in is required');
      }
      const result = await dataLayer.data.dispatchAdminAction(session.token, action);
      if (!result.ok) throw new Error(result.error.message);
      return action;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['panel-data'] }),
        queryClient.invalidateQueries({ queryKey: ['public-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['stats-lab'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-log'] }),
      ]);
      if (successMessage) {
        pushToast(successMessage, 'success');
      }
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Operation failed', 'danger');
    },
  });
}

export function getMemberRoles(member: Member, roleById: ReadonlyMap<string, Role>): Role[] {
  return member.roleIds
    .map((id) => roleById.get(id))
    .filter((role): role is Role => role !== undefined)
    .sort((a, b) => a.position - b.position);
}

export function getHighestRole(member: Member, roleById: ReadonlyMap<string, Role>): Role | null {
  const sorted = getMemberRoles(member, roleById);
  return sorted[0] ?? null;
}

export function getAvailablePeriods(
  entries: ReadonlyArray<{ periodKey: string }>,
  fallback = '2026-W48',
): string[] {
  const unique = Array.from(new Set(entries.map((entry) => entry.periodKey))).sort((a, b) =>
    b.localeCompare(a),
  );
  return unique.length > 0 ? unique : [fallback];
}

function linearChannel(hexByte: number): number {
  const s = hexByte / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function readableRoleColor(hex: string): string {
  const match = /^#([0-9A-Fa-f]{6})$/.exec(hex.trim());
  if (!match || !match[1]) return '#C9C9CE';
  const raw = match[1];
  const r = Number.parseInt(raw.slice(0, 2), 16);
  const g = Number.parseInt(raw.slice(2, 4), 16);
  const b = Number.parseInt(raw.slice(4, 6), 16);
  const luminance =
    0.2126 * linearChannel(r) + 0.7152 * linearChannel(g) + 0.0722 * linearChannel(b);
  return luminance < 0.12 ? '#C9C9CE' : hex;
}
