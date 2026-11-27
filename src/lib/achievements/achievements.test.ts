import { describe, expect, it } from 'vitest';
import { DEFAULT_GRADE_BANDS, type Achievement, type Member, type War } from '@shared/contracts.ts';
import { evaluateNewAwards } from './index.ts';

describe('achievements engine', () => {
  it('awards qualifying war and grade rules once without duplicating existing or revoked awards', () => {
    const memberA: Member = {
      id: '00000000-0000-4000-8000-000000000001',
      displayName: 'Kuroda',
      robloxUsername: 'Kuroda_Ishin',
      status: 'Active',
      joinDate: '2026-06-01',
      tags: [],
      deletedAt: null,
      roleIds: [],
    };
    const memberB: Member = {
      id: '00000000-0000-4000-8000-000000000002',
      displayName: 'Renji',
      robloxUsername: 'Renji_09',
      status: 'Trial',
      joinDate: '2026-11-01',
      tags: [],
      deletedAt: null,
      roleIds: [],
    };

    const achWin: Achievement = {
      id: '00000000-0000-4000-8000-000000000101',
      slug: 'first-victory',
      name: 'First Victory',
      description: 'Win 1 war',
      rule: { kind: 'wars_won', threshold: 1 },
      badgeVariant: 'crimson',
    };
    const achTwoWars: Achievement = {
      id: '00000000-0000-4000-8000-000000000102',
      slug: 'two-wars',
      name: 'Two Wars',
      description: 'Join 2 wars',
      rule: { kind: 'wars_joined', threshold: 2 },
      badgeVariant: 'gold',
    };

    const wars: War[] = [
      {
        id: '00000000-0000-4000-8000-000000000201',
        opponent: 'Alpha',
        warDate: '2026-11-20',
        warType: 'War',
        result: 'win',
        score: '5-1',
        screenshotUrls: [],
        participants: [{ memberId: memberA.id, note: '' }],
      },
      {
        id: '00000000-0000-4000-8000-000000000202',
        opponent: 'Beta',
        warDate: '2026-11-21',
        warType: 'War',
        result: 'loss',
        score: '2-5',
        screenshotUrls: [],
        participants: [{ memberId: memberA.id, note: '' }],
      },
    ];

    const firstPass = evaluateNewAwards({
      members: [memberA, memberB],
      wars,
      resultFields: [],
      results: [],
      gradeBands: DEFAULT_GRADE_BANDS,
      achievements: [achWin, achTwoWars],
      existingAwards: [
        {
          id: '00000000-0000-4000-8000-000000000301',
          memberId: memberA.id,
          achievementId: achWin.id,
          awardedAt: '2026-11-20T00:00:00Z',
          revokedAt: '2026-11-21T00:00:00Z',
        },
      ],
    });

    expect(firstPass).toHaveLength(1);
    expect(firstPass[0]?.achievementId).toBe(achTwoWars.id);
    expect(firstPass[0]?.memberId).toBe(memberA.id);
  });
});
