import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  ClipboardCheck,
  Radar,
  Settings,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { Link } from 'react-router';
import { DEFAULT_PUBLIC_SETTINGS, type VisitorVisibility } from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { KanjiWatermark } from '@/components/ui/KanjiWatermark.tsx';
import { Toggle } from '@/components/ui/Toggle.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useDataLayer } from '@/data/data-layer-context.ts';
import { useSession } from '@/features/auth/session-store.ts';
import { getAvailablePeriods, usePanelData } from '@/features/shared/usePanelData.ts';
import { computeMemberGrade } from '@/lib/grading/index.ts';

const VISIBILITY_LABELS: ReadonlyArray<{ key: keyof VisitorVisibility; label: string }> = [
  { key: 'roster', label: 'Roster & Roles' },
  { key: 'stats', label: 'Stats Charts' },
  { key: 'leaderboard', label: 'Leaderboard' },
  { key: 'results', label: 'Member Results' },
  { key: 'wars', label: 'War Log' },
  { key: 'achievements', label: 'Achievements' },
];

export function PanelHomePage() {
  const dataLayer = useDataLayer();
  const session = useSession();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((state) => state.push);
  const isAdmin = session?.claims.tier === 'admin';

  const settingsQuery = useQuery({
    queryKey: ['public-settings', dataLayer.mode],
    queryFn: async () => {
      const result = await dataLayer.data.readPublicSettings();
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
  });

  const panelQuery = usePanelData();

  const visibilityMutation = useMutation({
    mutationFn: async (next: VisitorVisibility) => {
      if (!session) throw new Error('Admin sign-in is required');
      const result = await dataLayer.data.updateVisitorVisibility(session.token, next);
      if (!result.ok) throw new Error(result.error.message);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['public-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['panel-data'] }),
      ]);
      pushToast('Visitor visibility updated', 'success');
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Update failed', 'danger');
    },
  });

  const publicSettings = settingsQuery.data ?? DEFAULT_PUBLIC_SETTINGS;
  const snapshot = panelQuery.data;

  const warRecord = useMemo(() => {
    const wars = snapshot?.wars ?? [];
    const wins = wars.filter((w) => w.result === 'win').length;
    const losses = wars.filter((w) => w.result === 'loss').length;
    const draws = wars.filter((w) => w.result === 'draw').length;
    return `${wins}W-${losses}L-${draws}D`;
  }, [snapshot?.wars]);

  const topScoreDisplay = useMemo(() => {
    if (!snapshot || snapshot.members.length === 0 || snapshot.results.length === 0) return '—';
    const latest = getAvailablePeriods(snapshot.results)[0];
    if (!latest) return '—';
    let best: { grade: string; score: number } | null = null;
    for (const member of snapshot.members) {
      const entries = snapshot.results.filter(
        (r) => r.memberId === member.id && r.periodKey === latest,
      );
      const computed = computeMemberGrade(snapshot.resultFields, entries, snapshot.gradeBands);
      if (computed.score !== null && computed.grade) {
        if (!best || computed.score > best.score) {
          best = { grade: computed.grade, score: computed.score };
        }
      }
    }
    return best ? `${best.grade} (${best.score}%)` : '—';
  }, [snapshot]);

  const modules = [
    {
      tag: 'Core',
      name: 'Stats Lab',
      summary: '5 hand-built SVG charts, comparisons & PNG cards.',
      to: '/panel/stats',
      cta: 'Open Lab',
      icon: Radar,
    },
    {
      tag: 'Roster',
      name: 'Members & Dossiers',
      summary: 'Searchable clan roster, CSV export & member profiles.',
      to: '/panel/members',
      cta: 'Open Roster',
      icon: Users,
    },
    {
      tag: 'Hierarchy',
      name: 'Roles & Permissions',
      summary: 'Drag-and-drop Discord-style rank hierarchy & tags.',
      to: '/panel/roles',
      cta: 'Edit Hierarchy',
      icon: Shield,
    },
    {
      tag: 'Metrics',
      name: 'Results & Grading',
      summary: 'Weighted evaluation fields, period trends & grade bands.',
      to: '/panel/results',
      cta: 'Open Results',
      icon: ClipboardCheck,
    },
    {
      tag: 'Combat',
      name: 'Wars & Achievements',
      summary: 'Match logs, auto war-count sync & SVG achievement badges.',
      to: '/panel/wars',
      cta: 'Open Wars',
      icon: Swords,
    },
    {
      tag: 'Rankings',
      name: 'Hall of Fame',
      summary: 'Manga podium rankings filtered by period & role.',
      to: '/panel/leaderboard',
      cta: 'View Hall',
      icon: Trophy,
    },
    ...(isAdmin
      ? [
          {
            tag: 'Admin',
            name: 'Settings, Audit & Backup',
            summary: 'Password rotation, audit trail & signed JSON backups.',
            to: '/panel/settings',
            cta: 'Manage',
            icon: Settings,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-8">
      <section className="crimson-offset relative overflow-hidden">
        <div className="clip-corners clip-corners-lg relative border-2 border-ink bg-charcoal p-6 sm:p-8">
          <KanjiWatermark className="absolute -right-6 -bottom-6 w-64" />

          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Badge variant={isAdmin ? 'gold' : 'crimson'}>
                  {isAdmin ? `Admin // ${session.claims.sub}` : 'Visitor // Read-Only'}
                </Badge>
                <Badge variant="outline">Ishin Clan: Arata</Badge>
              </div>
              <h1 className="text-4xl text-bone sm:text-6xl">COMMAND CENTER</h1>
              <div className="ink-slash w-44" aria-hidden="true" />
              <p className="m-0 max-w-2xl text-sm leading-relaxed text-ash">
                Full clan command workspace for Arata: custom stat charts, role hierarchy, weighted
                grading, war logs, Hall of Fame podium, and verified admin security.
              </p>
            </div>

            {!isAdmin ? (
              <Link
                to="/login"
                className="clip-corners clip-corners-sm speed-lines inline-flex min-h-[44px] shrink-0 items-center border-2 border-ink bg-crimson-deep px-5 py-2.5 text-xs font-bold tracking-[0.16em] text-bone uppercase hover:bg-crimson"
              >
                Admin Sign In
              </Link>
            ) : (
              <Link
                to="/panel/settings"
                className="clip-corners clip-corners-sm inline-flex min-h-[44px] shrink-0 items-center gap-2 border-2 border-gold bg-ink px-5 py-2.5 text-xs font-bold tracking-[0.16em] text-gold uppercase hover:bg-slate"
              >
                <Award className="h-4 w-4" aria-hidden="true" />
                <span>Admin Controls</span>
              </Link>
            )}
          </div>

          <div className="relative z-10 mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="clip-corners clip-corners-sm border-2 border-ink bg-ink/80 px-4 py-3">
              <p className="m-0 text-[11px] font-semibold tracking-[0.16em] text-ash uppercase">
                Active Members
              </p>
              <p className="tabular mt-1 mb-0 font-display text-3xl text-bone">
                {snapshot ? snapshot.members.filter((m) => m.status === 'Active').length : '—'}
              </p>
            </div>
            <div className="clip-corners clip-corners-sm border-2 border-ink bg-ink/80 px-4 py-3">
              <p className="m-0 text-[11px] font-semibold tracking-[0.16em] text-ash uppercase">
                Hierarchy Roles
              </p>
              <p className="tabular mt-1 mb-0 font-display text-3xl text-bone">
                {snapshot ? snapshot.roles.length : '—'}
              </p>
            </div>
            <div className="clip-corners clip-corners-sm border-2 border-ink bg-ink/80 px-4 py-3">
              <p className="m-0 text-[11px] font-semibold tracking-[0.16em] text-ash uppercase">
                War Record
              </p>
              <p className="tabular mt-1 mb-0 font-display text-3xl text-crimson-text">
                {warRecord}
              </p>
            </div>
            <div className="clip-corners clip-corners-sm border-2 border-ink bg-ink/80 px-4 py-3">
              <p className="m-0 text-[11px] font-semibold tracking-[0.16em] text-ash uppercase">
                Top Period Rank
              </p>
              <p className="tabular mt-1 mb-0 font-display text-3xl text-gold">{topScoreDisplay}</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.05fr_1.15fr]">
        <section aria-labelledby="visibility-heading" className="crimson-offset-deep min-w-0">
          <div className="clip-corners border-2 border-ink bg-charcoal p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink pb-3">
              <h2 id="visibility-heading" className="text-3xl text-bone">
                VISITOR VISIBILITY
              </h2>
              <span className="tabular text-xs text-gold">
                MAX AXES: {publicSettings.statAxisMax}
              </span>
            </div>

            {settingsQuery.isError ? (
              <p role="alert" className="m-0 text-sm text-crimson-text">
                {settingsQuery.error instanceof Error
                  ? settingsQuery.error.message
                  : 'Unable to load public settings.'}
              </p>
            ) : (
              <div className="space-y-3">
                {VISIBILITY_LABELS.map(({ key, label }) => {
                  const enabled = publicSettings.visitorVisibility[key];
                  return isAdmin ? (
                    <Toggle
                      key={key}
                      label={label}
                      checked={enabled}
                      disabled={visibilityMutation.isPending}
                      onChange={(checked) =>
                        visibilityMutation.mutate({
                          ...publicSettings.visitorVisibility,
                          [key]: checked,
                        })
                      }
                    />
                  ) : (
                    <div
                      key={key}
                      className="flex min-h-[44px] items-center justify-between border-b border-slate pb-2"
                    >
                      <span className="text-sm font-semibold text-bone">{label}</span>
                      <Badge variant={enabled ? 'gold' : 'outline'}>
                        {enabled ? 'Visible' : 'Private'}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="modules-heading" className="min-w-0 space-y-4">
          <h2 id="modules-heading" className="text-3xl text-bone">
            PANEL MODULES
          </h2>
          <div className="grid gap-3">
            {modules.map((module) => {
              const Icon = module.icon;
              return (
                <div
                  key={module.to}
                  className="clip-corners clip-corners-sm flex flex-wrap items-center justify-between gap-3 border-2 border-ink bg-slate px-4 py-3 sm:flex-nowrap sm:gap-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="clip-corners clip-corners-sm flex h-10 w-10 shrink-0 items-center justify-center border border-ash/30 bg-ink text-crimson-text">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="m-0 text-xs font-bold tracking-[0.16em] text-crimson-text uppercase">
                        {module.tag}
                      </p>
                      <p className="m-0 truncate font-display text-2xl text-bone uppercase">
                        {module.name}
                      </p>
                      <p className="m-0 text-xs text-ash">{module.summary}</p>
                    </div>
                  </div>
                  <Link
                    to={module.to}
                    className="clip-corners clip-corners-sm inline-flex min-h-[44px] shrink-0 items-center border-2 border-ink bg-crimson-deep px-4 py-1.5 text-xs font-bold tracking-[0.14em] text-bone uppercase hover:bg-crimson"
                  >
                    {module.cta}
                  </Link>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
