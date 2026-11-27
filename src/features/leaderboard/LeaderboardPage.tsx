import { useMemo, useState } from 'react';
import { Crown, Trophy } from 'lucide-react';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/Badge.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { MemberCrest } from '@/components/ui/MemberCrest.tsx';
import { RoleIcon } from '@/components/ui/RoleIcon.tsx';
import { Select } from '@/components/ui/Select.tsx';
import { useSession } from '@/features/auth/session-store.ts';
import {
  getAvailablePeriods,
  getHighestRole,
  readableRoleColor,
  usePanelData,
} from '@/features/shared/usePanelData.ts';
import { computeMemberGrade, gradeBadgeVariant } from '@/lib/grading/index.ts';

export function LeaderboardPage() {
  const session = useSession();
  const isAdmin = session?.claims.tier === 'admin' && !session.claims.mustChangePassword;
  const panelQuery = usePanelData();

  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const data = panelQuery.data;

  const periods = useMemo(
    () => getAvailablePeriods(data?.results ?? [], '2026-W48'),
    [data?.results],
  );
  const activePeriod = selectedPeriod || periods[0] || '2026-W48';

  const roleById = useMemo(() => new Map((data?.roles ?? []).map((r) => [r.id, r])), [data?.roles]);

  const rankedRows = useMemo(() => {
    if (!data) return [];
    const warsWonMap = new Map<string, number>();
    for (const war of data.wars) {
      if (war.result !== 'win') continue;
      for (const participant of war.participants) {
        warsWonMap.set(participant.memberId, (warsWonMap.get(participant.memberId) ?? 0) + 1);
      }
    }

    return data.members
      .filter((m) => m.deletedAt === null)
      .filter((m) => roleFilter === 'all' || m.roleIds.includes(roleFilter))
      .map((member) => {
        const entries = data.results.filter(
          (r) => r.memberId === member.id && r.periodKey === activePeriod,
        );
        const computed = computeMemberGrade(data.resultFields, entries, data.gradeBands);
        return {
          member,
          topRole: getHighestRole(member, roleById),
          score: computed.score,
          grade: computed.grade,
          scoredCount: computed.scoredCount,
          missingCount: computed.missingCount,
          warsWon: warsWonMap.get(member.id) ?? 0,
        };
      })
      .sort((a, b) => {
        const sa = a.score ?? -1;
        const sb = b.score ?? -1;
        return (
          sb - sa ||
          b.warsWon - a.warsWon ||
          a.member.displayName.localeCompare(b.member.displayName)
        );
      });
  }, [data, roleFilter, activePeriod, roleById]);

  if (panelQuery.isLoading) {
    return (
      <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-sm text-ash">
        Loading Hall of Fame...
      </div>
    );
  }

  if (!data) {
    return <EmptyState title="Leaderboard Unavailable" description="Unable to load rankings." />;
  }

  if (!isAdmin && !data.settings.visitorVisibility.leaderboard) {
    return (
      <EmptyState
        title="Hall of Fame Is Private"
        description="The clan admin has restricted public leaderboard visibility."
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

  const topThree = rankedRows.slice(0, 3);
  const podiumStyles = [
    {
      label: 'RANK #01',
      borderClass: 'border-gold bg-ink crimson-offset',
      rankColor: 'text-gold',
    },
    {
      label: 'RANK #02',
      borderClass: 'border-crimson bg-charcoal',
      rankColor: 'text-crimson-text',
    },
    {
      label: 'RANK #03',
      borderClass: 'border-ash/50 bg-slate',
      rankColor: 'text-ash',
    },
  ] as const;

  return (
    <div className="space-y-6">
      <section className="crimson-offset">
        <div className="clip-corners flex flex-wrap items-end justify-between gap-4 border-2 border-ink bg-charcoal p-5 sm:p-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="gold">Hall of Fame</Badge>
              <Badge variant="crimson">
                <span className="tabular">{activePeriod}</span>
              </Badge>
            </div>
            <h1 className="text-4xl text-bone sm:text-5xl">LEADERBOARD &amp; PODIUM</h1>
          </div>

          <div className="grid w-full gap-3 sm:w-auto sm:grid-cols-2">
            <Select
              label="Period"
              value={activePeriod}
              onChange={setSelectedPeriod}
              options={periods.map((p) => ({ value: p, label: p }))}
            />
            <Select
              label="Role Filter"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'all', label: 'All Roles' },
                ...data.roles.map((r) => ({ value: r.id, label: r.name })),
              ]}
            />
          </div>
        </div>
      </section>

      {rankedRows.length === 0 ? (
        <EmptyState
          title="No Ranked Members"
          description="Add members and period results to populate the Hall of Fame podium."
        />
      ) : (
        <>
          <section aria-label="Top 3 Podium" className="grid gap-4 md:grid-cols-3">
            {topThree.map((entry, idx) => {
              const style = podiumStyles[idx] ?? podiumStyles[2];
              return (
                <article
                  key={entry.member.id}
                  className={`clip-corners border-2 p-5 ${style.borderClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-display text-2xl tracking-wider ${style.rankColor}`}>
                      {style.label}
                    </span>
                    {idx === 0 ? (
                      <Crown className="h-5 w-5 text-gold" aria-hidden="true" />
                    ) : (
                      <Trophy className="h-4 w-4 text-ash" aria-hidden="true" />
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-3">
                    <MemberCrest
                      name={entry.member.displayName}
                      accentColor={entry.topRole?.color ?? '#E3151A'}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <Link
                        to={`/panel/members/${entry.member.id}`}
                        className="block truncate font-display text-3xl text-bone uppercase hover:text-gold"
                      >
                        {entry.member.displayName}
                      </Link>
                      <p className="m-0 truncate text-xs text-ash">
                        {entry.topRole?.name ?? 'Unassigned'} · @{entry.member.robloxUsername}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-ash/20 pt-3">
                    {entry.grade && entry.score !== null ? (
                      <Badge variant={gradeBadgeVariant(entry.grade)}>
                        <span className="tabular">
                          {entry.grade} · {entry.score}%
                        </span>
                      </Badge>
                    ) : (
                      <Badge variant="outline">Unscored</Badge>
                    )}
                    <span className="tabular text-xs font-semibold text-ash uppercase">
                      {entry.warsWon} War Wins
                    </span>
                  </div>
                </article>
              );
            })}
          </section>

          <section className="clip-corners overflow-x-auto border-2 border-ink bg-charcoal p-5">
            <h2 className="mb-3 text-2xl text-bone">FULL STANDINGS</h2>
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b-2 border-ink text-xs text-ash uppercase">
                  <th className="py-2 pr-3">Rank</th>
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Grade</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2">Wars Won</th>
                </tr>
              </thead>
              <tbody>
                {rankedRows.map((row, idx) => (
                  <tr key={row.member.id} className="border-b border-ink/70">
                    <td className="tabular py-3 pr-3 font-bold text-gold">#{idx + 1}</td>
                    <td className="py-3 pr-3">
                      <Link
                        to={`/panel/members/${row.member.id}`}
                        className="font-semibold text-bone hover:text-gold"
                      >
                        {row.member.displayName}
                      </Link>
                    </td>
                    <td className="py-3 pr-3">
                      {row.topRole ? (
                        <span
                          className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase"
                          style={{ color: readableRoleColor(row.topRole.color) }}
                        >
                          <RoleIcon
                            icon={row.topRole.icon}
                            color={readableRoleColor(row.topRole.color)}
                            className="h-3.5 w-3.5"
                          />
                          <span>{row.topRole.name}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-ash">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <Badge variant={gradeBadgeVariant(row.grade)}>{row.grade ?? '—'}</Badge>
                    </td>
                    <td className="tabular py-3 pr-3 font-bold text-bone">
                      {row.score !== null ? `${row.score}%` : 'Unscored'}
                    </td>
                    <td className="tabular py-3 text-ash">{row.warsWon}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}
