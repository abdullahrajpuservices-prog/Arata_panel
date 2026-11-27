import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Award, Download, Edit3, Shield } from 'lucide-react';
import { Link, useParams } from 'react-router';
import type { ChartType } from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { MemberCrest } from '@/components/ui/MemberCrest.tsx';
import { RoleIcon } from '@/components/ui/RoleIcon.tsx';
import { SyncedStatInput } from '@/components/ui/SyncedStatInput.tsx';
import { Tabs, type TabItem } from '@/components/ui/Tabs.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useSession } from '@/features/auth/session-store.ts';
import {
  getAvailablePeriods,
  getMemberRoles,
  readableRoleColor,
  useAdminActionMutation,
  usePanelData,
} from '@/features/shared/usePanelData.ts';
import { ColumnBarsChart } from '@/features/stats-lab/charts/ColumnBarsChart.tsx';
import { PeriodTrendChart, type PeriodTrendPoint } from '@/features/results/PeriodTrendChart.tsx';
import { HexPlayerCard } from '@/features/stats-lab/charts/HexPlayerCard.tsx';
import { HorizontalBarsChart } from '@/features/stats-lab/charts/HorizontalBarsChart.tsx';
import { PolarAreaChart } from '@/features/stats-lab/charts/PolarAreaChart.tsx';
import { RadarChart } from '@/features/stats-lab/charts/RadarChart.tsx';
import type { ChartSeries } from '@/features/stats-lab/charts/chart-types.ts';
import { exportShareCardPng, type ShareCardAspect } from '@/lib/export/share-card.ts';
import { computeMemberGrade, gradeBadgeVariant } from '@/lib/grading/index.ts';
import { computeCompositeScore, previewGradeLetter } from '@/lib/scale/index.ts';
import { MemberFormDialog, type MemberFormValues } from './MemberFormDialog.tsx';

const CHART_TABS: readonly TabItem<ChartType>[] = [
  { id: 'radar', label: 'Radar' },
  { id: 'polar', label: 'Polar' },
  { id: 'horizontal-bars', label: 'H-Bars' },
  { id: 'column-bars', label: 'Columns' },
  { id: 'hex-card', label: 'Hex Card' },
];

export function MemberDetailPage() {
  const { memberId } = useParams<{ memberId: string }>();
  const session = useSession();
  const isAdmin = session?.claims.tier === 'admin' && !session.claims.mustChangePassword;
  const panelQuery = usePanelData();
  const actionMutation = useAdminActionMutation();
  const pushToast = useToastStore((state) => state.push);

  const [chartType, setChartType] = useState<ChartType>('radar');
  const [editOpen, setEditOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [statOverride, setStatOverride] = useState<{
    memberId: string;
    values: Record<string, number>;
  } | null>(null);
  const [saveLabel, setSaveLabel] = useState('');
  const chartSvgRef = useRef<SVGSVGElement | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const data = panelQuery.data;
  const member = data?.members.find((m) => m.id === memberId && m.deletedAt === null);

  const roleById = useMemo(() => new Map((data?.roles ?? []).map((r) => [r.id, r])), [data?.roles]);

  const activeStats = useMemo(() => {
    if (!data) return [];
    const primarySet = data.statSets[0];
    const limit = data.settings.statAxisMax;
    if (primarySet) {
      const fromSet = primarySet.statIds
        .map((id) => data.stats.find((s) => s.id === id))
        .filter((item): item is NonNullable<typeof item> => item !== undefined);
      if (fromSet.length >= 3) return fromSet.slice(0, limit);
    }
    return data.stats.slice(0, limit);
  }, [data]);

  const savedValues = useMemo(() => {
    const map: Record<string, number> = {};
    if (!data || !member) return map;
    for (const stat of activeStats) {
      const match = data.memberStats.find(
        (entry) => entry.memberId === member.id && entry.statId === stat.id,
      );
      map[stat.id] = match?.value ?? 50;
    }
    return map;
  }, [data, member, activeStats]);

  const currentValues =
    statOverride && statOverride.memberId === memberId ? statOverride.values : savedValues;

  if (panelQuery.isLoading) {
    return (
      <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-sm text-ash">
        Loading member dossier...
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        title="Member Data Unavailable"
        description="Unable to load clan member data right now."
      />
    );
  }

  if (!isAdmin && !data.settings.visitorVisibility.roster) {
    return (
      <EmptyState
        title="Roster Is Private"
        description="The clan admin has restricted public member dossiers."
      />
    );
  }

  if (!member) {
    return (
      <EmptyState
        title="Member Not Found"
        description="This member does not exist or has been removed from the active roster."
        action={
          <Link
            to="/panel/members"
            className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center border-2 border-ink bg-crimson-deep px-4 py-2 text-xs font-bold tracking-[0.14em] text-bone uppercase hover:bg-crimson"
          >
            Back to Roster
          </Link>
        }
      />
    );
  }

  const targetMember = member;
  const roles = getMemberRoles(targetMember, roleById);
  const topColor = roles[0]?.color ?? '#E3151A';
  const priv = isAdmin ? data.memberPrivate.find((p) => p.memberId === targetMember.id) : undefined;
  const scale = {
    min: data.statSets[0]?.scaleMin ?? 0,
    max: data.statSets[0]?.scaleMax ?? 100,
  };

  const chartSeries: ChartSeries[] = [
    {
      id: targetMember.id,
      name: targetMember.displayName,
      values: currentValues,
      kind: 'primary',
    },
  ];

  const periods = getAvailablePeriods(data.results);
  const latestPeriod = periods[0] ?? '2026-W48';
  const latestResults = data.results.filter(
    (r) => r.memberId === targetMember.id && r.periodKey === latestPeriod,
  );
  const gradeSummary = computeMemberGrade(data.resultFields, latestResults, data.gradeBands);

  const memberTrendPoints: PeriodTrendPoint[] = [...periods].reverse().map((periodKey) => {
    const memberEntries = data.results.filter(
      (r) => r.memberId === targetMember.id && r.periodKey === periodKey,
    );
    const memberScore = computeMemberGrade(data.resultFields, memberEntries, data.gradeBands).score;
    const clanScores: number[] = [];
    for (const candidate of data.members) {
      const cEntries = data.results.filter(
        (r) => r.memberId === candidate.id && r.periodKey === periodKey,
      );
      const score = computeMemberGrade(data.resultFields, cEntries, data.gradeBands).score;
      if (score !== null) clanScores.push(score);
    }
    const clanAverage =
      clanScores.length > 0
        ? Math.round((clanScores.reduce((a, b) => a + b, 0) / clanScores.length) * 10) / 10
        : null;
    return { periodKey, memberScore, clanAverage };
  });

  const memberWars = data.wars.filter((war) =>
    war.participants.some((p) => p.memberId === targetMember.id),
  );
  const warsWon = memberWars.filter((war) => war.result === 'win').length;

  const unlockedAchievements = data.memberAchievements
    .filter((ma) => ma.memberId === targetMember.id && ma.revokedAt === null)
    .map((ma) => ({
      award: ma,
      def: data.achievements.find((a) => a.id === ma.achievementId),
    }))
    .filter((item): item is { award: typeof item.award; def: NonNullable<typeof item.def> } =>
      Boolean(item.def),
    );

  function handleStatChange(statId: string, nextVal: number) {
    if (!isAdmin) return;
    const nextValues = { ...currentValues, [statId]: nextVal };
    setStatOverride({ memberId: targetMember.id, values: nextValues });
    setSaveLabel('Saving...');

    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      try {
        await actionMutation.mutateAsync({
          action: 'memberStats.saveBatch',
          payload: {
            memberId: targetMember.id,
            entries: activeStats.map((stat) => ({
              statId: stat.id,
              value: nextValues[stat.id] ?? 50,
            })),
          },
        });
        setSaveLabel('Saved');
      } catch {
        setSaveLabel('Save failed');
      }
    }, 400);
  }

  async function handleExport(aspect: ShareCardAspect) {
    const svg = chartSvgRef.current;
    if (!svg) return;
    setExporting(true);
    try {
      const composite = computeCompositeScore(
        currentValues,
        activeStats.map((stat) => stat.id),
        scale.min,
        scale.max,
      );
      const exportResult = await exportShareCardPng({
        aspect,
        svgElement: svg,
        playerName: targetMember.displayName,
        chartLabel: chartType,
        compositeScore: composite,
        gradeLabel: previewGradeLetter(composite),
      });
      const link = document.createElement('a');
      link.href = exportResult.dataUrl;
      link.download = exportResult.fileName;
      link.click();
      pushToast(`Exported ${aspect} PNG card`, 'success');
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveProfile(values: MemberFormValues): Promise<boolean> {
    try {
      await actionMutation.mutateAsync({
        action: 'members.update',
        payload: { id: targetMember.id, ...values },
      });
      pushToast(`Updated ${values.displayName}`, 'success');
      return true;
    } catch {
      return false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/panel/members"
          className="clip-corners clip-corners-sm inline-flex min-h-[44px] items-center gap-2 border-2 border-ash/40 bg-slate px-4 py-2 text-xs font-semibold tracking-[0.14em] text-bone uppercase hover:border-gold hover:text-gold"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Roster</span>
        </Link>

        {isAdmin ? (
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={<Edit3 className="h-4 w-4" />}
            onClick={() => setEditOpen(true)}
          >
            Edit Profile
          </Button>
        ) : null}
      </div>

      <section className="crimson-offset">
        <div className="clip-corners border-2 border-ink bg-charcoal p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <MemberCrest name={targetMember.displayName} accentColor={topColor} size="lg" />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="crimson">{targetMember.status}</Badge>
                  {gradeSummary.grade && gradeSummary.score !== null ? (
                    <Badge variant={gradeBadgeVariant(gradeSummary.grade)}>
                      <span className="tabular">
                        Grade {gradeSummary.grade} · {gradeSummary.score}% ({latestPeriod})
                      </span>
                    </Badge>
                  ) : null}
                </div>
                <h1 className="text-4xl text-bone sm:text-5xl">{targetMember.displayName}</h1>
                <p className="tabular m-0 text-xs text-ash uppercase">
                  @{targetMember.robloxUsername} · Joined {targetMember.joinDate} ·{' '}
                  {memberWars.length} Wars ({warsWon} Wins)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {roles.map((role) => (
                <span
                  key={role.id}
                  style={{
                    borderColor: readableRoleColor(role.color),
                    color: readableRoleColor(role.color),
                  }}
                  className="clip-corners clip-corners-sm inline-flex items-center gap-1.5 border-2 bg-ink px-3 py-1.5 text-xs font-bold uppercase"
                >
                  <RoleIcon
                    icon={role.icon}
                    color={readableRoleColor(role.color)}
                    className="h-4 w-4"
                  />
                  <span>{role.name}</span>
                </span>
              ))}
            </div>
          </div>

          {targetMember.tags.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {targetMember.tags.map((tag) => (
                <span
                  key={tag}
                  className="border border-ash/30 bg-slate px-2.5 py-0.5 text-xs text-ash"
                >
                  {tag}
                </span>
              ))}
            </div>
          ) : null}

          {isAdmin && priv ? (
            <div
              data-testid="member-private-dossier"
              className="mt-4 border-t-2 border-ink pt-4 text-xs text-ash"
            >
              <span className="font-bold tracking-wider text-gold uppercase">
                Admin-Only Private Dossier:
              </span>{' '}
              Discord: <strong className="text-bone">{priv.discordTag ?? 'Not provided'}</strong> ·
              Notes: <span className="text-bone">{priv.notes || 'None'}</span>
            </div>
          ) : null}
        </div>
      </section>

      {data.settings.visitorVisibility.stats || isAdmin ? (
        <section className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <div className="crimson-offset-deep">
            <div className="clip-corners border-2 border-ink bg-charcoal p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-3xl text-bone">MEMBER STATS</h2>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={exporting}
                    leadingIcon={<Download className="h-4 w-4" />}
                    onClick={() => void handleExport('16:9')}
                  >
                    PNG 16:9
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={exporting}
                    leadingIcon={<Download className="h-4 w-4" />}
                    onClick={() => void handleExport('1:1')}
                  >
                    PNG 1:1
                  </Button>
                </div>
              </div>

              <Tabs
                label="Chart switcher"
                items={CHART_TABS}
                value={chartType}
                onChange={setChartType}
                compact
              />

              <div className="mt-4">
                {activeStats.length < 3 ? (
                  <p className="text-sm text-ash">
                    Need at least 3 configured stats to render chart.
                  </p>
                ) : null}

                {activeStats.length >= 3 && chartType === 'radar' ? (
                  <RadarChart
                    svgRef={chartSvgRef}
                    stats={activeStats}
                    values={currentValues}
                    scale={scale}
                    series={chartSeries}
                    playerName={targetMember.displayName}
                  />
                ) : null}

                {activeStats.length >= 3 && chartType === 'polar' ? (
                  <PolarAreaChart
                    svgRef={chartSvgRef}
                    stats={activeStats}
                    values={currentValues}
                    scale={scale}
                    series={chartSeries}
                    playerName={targetMember.displayName}
                  />
                ) : null}

                {activeStats.length >= 3 && chartType === 'horizontal-bars' ? (
                  <HorizontalBarsChart
                    svgRef={chartSvgRef}
                    stats={activeStats}
                    values={currentValues}
                    scale={scale}
                    series={chartSeries}
                    playerName={targetMember.displayName}
                  />
                ) : null}

                {activeStats.length >= 3 && chartType === 'column-bars' ? (
                  <ColumnBarsChart
                    svgRef={chartSvgRef}
                    stats={activeStats}
                    values={currentValues}
                    scale={scale}
                    series={chartSeries}
                    playerName={targetMember.displayName}
                  />
                ) : null}

                {activeStats.length >= 3 && chartType === 'hex-card' ? (
                  <HexPlayerCard
                    svgRef={chartSvgRef}
                    stats={activeStats}
                    values={currentValues}
                    scale={scale}
                    series={chartSeries}
                    playerName={targetMember.displayName}
                  />
                ) : null}
              </div>
            </div>
          </div>

          <div className="clip-corners border-2 border-ink bg-charcoal p-5">
            <div className="mb-4 flex items-center justify-between border-b-2 border-ink pb-3">
              <h2 className="text-2xl text-bone">STAT VALUES</h2>
              {isAdmin && saveLabel ? (
                <span className="text-xs font-semibold text-gold uppercase">{saveLabel}</span>
              ) : null}
            </div>

            {isAdmin ? (
              <div className="space-y-3">
                {activeStats.map((stat) => (
                  <SyncedStatInput
                    key={stat.id}
                    name={stat.name}
                    description={stat.description}
                    value={currentValues[stat.id] ?? scale.min}
                    min={scale.min}
                    max={scale.max}
                    onChange={(val) => handleStatChange(stat.id, val)}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeStats.map((stat) => (
                  <div
                    key={stat.id}
                    className="flex items-center justify-between border-b border-ink pb-2 text-sm"
                  >
                    <span className="font-semibold text-bone">{stat.name}</span>
                    <span className="tabular font-bold text-gold">
                      {currentValues[stat.id] ?? scale.min} / {scale.max}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="clip-corners border-2 border-ink bg-charcoal p-5">
          <div className="mb-4 flex items-center justify-between border-b-2 border-ink pb-3">
            <h2 className="text-2xl text-bone">RESULTS BREAKDOWN ({latestPeriod})</h2>
            {gradeSummary.grade && gradeSummary.score !== null ? (
              <Badge variant={gradeBadgeVariant(gradeSummary.grade)}>
                {gradeSummary.grade} · {gradeSummary.score}%
              </Badge>
            ) : null}
          </div>

          {!isAdmin && !data.settings.visitorVisibility.results ? (
            <p className="text-sm text-ash">Result metrics are currently private.</p>
          ) : gradeSummary.breakdowns.length === 0 ? (
            <p className="text-sm text-ash">No active result fields configured yet.</p>
          ) : (
            <div className="space-y-2">
              {gradeSummary.breakdowns.map((item) => (
                <div
                  key={item.fieldId}
                  className="flex items-center justify-between border-b border-ink py-1.5 text-sm"
                >
                  <div>
                    <span className="font-semibold text-bone">{item.fieldName}</span>
                    <span className="tabular ml-2 text-xs text-ash">(w:{item.weight})</span>
                  </div>
                  <span
                    className={
                      item.missing
                        ? 'text-xs font-semibold text-ash uppercase'
                        : 'tabular font-bold text-gold'
                    }
                  >
                    {item.missing
                      ? 'Missing (Excluded)'
                      : `${item.rawDisplay} · ${item.contributionPoints}%`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="clip-corners border-2 border-ink bg-charcoal p-5">
          <div className="mb-4 flex items-center justify-between border-b-2 border-ink pb-3">
            <h2 className="text-2xl text-bone">ACHIEVEMENTS</h2>
            <Award className="h-5 w-5 text-gold" aria-hidden="true" />
          </div>

          {!isAdmin && !data.settings.visitorVisibility.achievements ? (
            <p className="text-sm text-ash">Member achievements are currently private.</p>
          ) : unlockedAchievements.length === 0 ? (
            <p className="text-sm text-ash">No unlocked achievements recorded yet.</p>
          ) : (
            <div className="grid gap-2.5">
              {unlockedAchievements.map(({ award, def }) => (
                <div
                  key={award.id}
                  className="clip-corners clip-corners-sm flex items-center justify-between border-2 border-ink bg-slate px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <Shield className="h-4 w-4 text-gold" aria-hidden="true" />
                    <div>
                      <p className="m-0 font-semibold text-bone">{def.name}</p>
                      <p className="m-0 text-xs text-ash">{def.description}</p>
                    </div>
                  </div>
                  <span className="tabular text-[11px] text-ash">
                    {award.awardedAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {(isAdmin || data.settings.visitorVisibility.results) && memberTrendPoints.length > 0 ? (
        <section className="clip-corners border-2 border-ink bg-charcoal p-5">
          <h2 className="mb-3 text-2xl text-bone">PERIOD SCORE TREND</h2>
          <PeriodTrendChart points={memberTrendPoints} memberLabel={targetMember.displayName} />
        </section>
      ) : null}

      <MemberFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        editingMember={targetMember}
        editingPrivate={priv}
        roles={data.roles}
        submitting={actionMutation.isPending}
        onSubmit={handleSaveProfile}
      />
    </div>
  );
}
