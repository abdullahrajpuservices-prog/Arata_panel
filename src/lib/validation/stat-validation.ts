import { statDescriptionSchema, statNameSchema, type StatItem } from '@shared/contracts.ts';

export type StatDraftValidation =
  | { ok: true; name: string; description: string }
  | { ok: false; field: 'name' | 'description'; message: string };

export function validateStatDraft(
  rawName: string,
  rawDescription: string,
  existingStats: readonly StatItem[],
  excludeId?: string,
): StatDraftValidation {
  const parsedName = statNameSchema.safeParse(rawName);
  if (!parsedName.success) {
    return {
      ok: false,
      field: 'name',
      message: parsedName.error.issues[0]?.message ?? 'Invalid stat name',
    };
  }

  const parsedDescription = statDescriptionSchema.safeParse(rawDescription);
  if (!parsedDescription.success) {
    return {
      ok: false,
      field: 'description',
      message: parsedDescription.error.issues[0]?.message ?? 'Invalid description',
    };
  }

  const normalized = parsedName.data.toLowerCase();
  const duplicate = existingStats.some(
    (stat) => stat.id !== excludeId && stat.name.toLowerCase() === normalized,
  );
  if (duplicate) {
    return {
      ok: false,
      field: 'name',
      message: `A stat named "${parsedName.data}" already exists`,
    };
  }

  return {
    ok: true,
    name: parsedName.data,
    description: parsedDescription.data,
  };
}
