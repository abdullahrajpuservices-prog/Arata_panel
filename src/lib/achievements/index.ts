import type {
  Achievement,
  GradeBand,
  Member,
  MemberAchievement,
  ResultEntry,
  ResultField,
  War,
} from '@shared/contracts.ts';
import { computeMemberGrade } from '../grading/index.ts';

export interface EvaluateAwardsInput {
  members: ReadonlyArray<Member>;
  wars: ReadonlyArray<War>;
  resultFields: ReadonlyArray<ResultField>;
  results: ReadonlyArray<ResultEntry>;
  gradeBands: ReadonlyArray<GradeBand>;
  achievements: ReadonlyArray<Achievement>;
  existingAwards: ReadonlyArray<MemberAchievement>;
}

export interface PendingAward {
  memberId: string;
  achievementId: string;
  memberName: string;
  achievementName: string;
}

export function evaluateNewAwards(input: EvaluateAwardsInput): PendingAward[] {
  const activeMembers = input.members.filter((member) => member.deletedAt === null);
  const existingKeys = new Set(
    input.existingAwards.map((award) => `${award.memberId}:${award.achievementId}`),
  );

  const warJoinedCount = new Map<string, number>();
  const warWonCount = new Map<string, number>();
  for (const war of input.wars) {
    for (const participant of war.participants) {
      warJoinedCount.set(participant.memberId, (warJoinedCount.get(participant.memberId) ?? 0) + 1);
      if (war.result === 'win') {
        warWonCount.set(participant.memberId, (warWonCount.get(participant.memberId) ?? 0) + 1);
      }
    }
  }

  const periods = Array.from(new Set(input.results.map((r) => r.periodKey)));
  const fieldByLowerName = new Map(
    input.resultFields.map((field) => [field.name.trim().toLowerCase(), field]),
  );

  const pending: PendingAward[] = [];

  for (const member of activeMembers) {
    const memberResults = input.results.filter((entry) => entry.memberId === member.id);

    for (const achievement of input.achievements) {
      const key = `${member.id}:${achievement.id}`;
      if (existingKeys.has(key)) continue;

      let qualified = false;
      const rule = achievement.rule;

      if (rule.kind === 'wars_joined') {
        qualified = (warJoinedCount.get(member.id) ?? 0) >= rule.threshold;
      } else if (rule.kind === 'wars_won') {
        qualified = (warWonCount.get(member.id) ?? 0) >= rule.threshold;
      } else if (rule.kind === 'result_field') {
        const field = fieldByLowerName.get(rule.fieldName.trim().toLowerCase());
        if (field) {
          const matchingValues = memberResults
            .filter((entry) => entry.fieldId === field.id && entry.valueNumeric !== null)
            .map((entry) => entry.valueNumeric)
            .filter((value): value is number => value !== null);
          qualified = matchingValues.some((value) =>
            rule.operator === 'gte' ? value >= rule.threshold : value <= rule.threshold,
          );
        }
      } else if (rule.kind === 'grade_min') {
        qualified = periods.some((periodKey) => {
          const periodEntries = memberResults.filter((entry) => entry.periodKey === periodKey);
          const computed = computeMemberGrade(input.resultFields, periodEntries, input.gradeBands);
          return computed.score !== null && computed.score >= rule.minScore;
        });
      }

      if (qualified) {
        existingKeys.add(key);
        pending.push({
          memberId: member.id,
          achievementId: achievement.id,
          memberName: member.displayName,
          achievementName: achievement.name,
        });
      }
    }
  }

  return pending;
}
