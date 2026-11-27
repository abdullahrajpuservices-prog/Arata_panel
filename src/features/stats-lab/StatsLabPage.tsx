import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  BarChartHorizontal,
  Download,
  Eye,
  Hexagon,
  PieChart,
  Radar,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import { useSearchParams } from 'react-router';
import {
  STAT_ABSOLUTE_MAX_AXES,
  STAT_MIN_AXES,
  playerNameSchema,
  type AdminAction,
  type ChartType,
  type StatItem,
  type StatSet,
} from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { Drawer } from '@/components/ui/Drawer.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { NumberField } from '@/components/ui/NumberField.tsx';
import { SyncedStatInput } from '@/components/ui/SyncedStatInput.tsx';
import { Tabs, type TabItem } from '@/components/ui/Tabs.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useDataLayer } from '@/data/data-layer-context.ts';
import type { StatsLabSnapshot } from '@/data/ports/index.ts';
import { useSession } from '@/features/auth/session-store.ts';
import {
  exportShareCardPng,
  triggerPngDownload,
  type ShareCardAspect,
} from '@/lib/export/share-card.ts';
import {
  clampValue,
  computeCompositeScore,
  findTopStatIds,
  previewGradeLetter,
} from '@/lib/scale/index.ts';
import { decodeStatsLabShareState, encodeStatsLabShareState } from '@/lib/url-state/index.ts';
import { AxesPanel } from './AxesPanel.tsx';
import { ComparePanel, type CompareDraftSeries } from './ComparePanel.tsx';
import { SetsPanel } from './SetsPanel.tsx';
import { ChartLegend } from './charts/ChartLegend.tsx';
import { ColumnBarsChart } from './charts/ColumnBarsChart.tsx';
import { HexPlayerCard } from './charts/HexPlayerCard.tsx';
import { HorizontalBarsChart } from './charts/HorizontalBarsChart.tsx';
import { PolarAreaChart } from './charts/PolarAreaChart.tsx';
import { RadarChart } from './charts/RadarChart.tsx';
import type { ChartSeries } from './charts/chart-types.ts';

type ControlTabId = 'values' | 'axes' | 'compare' | 'sets';

const CHART_TABS: readonly TabItem<ChartType>[] = [
  { id: 'radar', label: 'Radar', icon: <Radar className="h-4 w-4" /> },
  { id: 'polar', label: 'Polar', icon: <PieChart className="h-4 w-4" /> },
  { id: 'horizontal-bars', label: 'H-Bars', icon: <BarChartHorizontal className="h-4 w-4" /> },
  { id: 'column-bars', label: 'Columns', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'hex-card', label: 'Hex Card', icon: <Hexagon className="h-4 w-4" /> },
];

const CONTROL_TABS: readonly TabItem<ControlTabId>[] = [
  { id: 'values', label: 'Values' },
  { id: 'axes', label: 'Axes' },
  { id: 'compare', label: 'Compare' },
  { id: 'sets', label: 'Sets & Scale' },
];

interface LabDraftState {
  chartType: ChartType;
  playerName: string;
  activeSetId: string | null;
  selectedStatIds: string[];
  virtualStats: StatItem[];
  scaleMin: number;
  scaleMax: number;
  ringCount: number;
  values: Record<string, number>;
  compareSeries: CompareDraftSeries[];
  shareError: string | undefined;
}

function defaultSeedValue(min: number, max: number, index: number): number {
  const ratio = [0.78, 0.84, 0.72, 0.68, 0.88, 0.74, 0.81, 0.64, 0.76, 0.85][index % 10] ?? 0.75;
  return clampValue(Math.round((min + (max - min) * ratio) * 10) / 10, min, max);
}

function buildStateFromSnapshot(
  snapshot: StatsLabSnapshot,
  rawShareParam: string | null,
): LabDraftState {
  if (rawShareParam) {
    const decoded = decodeStatsLabShareState(rawShareParam);
    if (decoded.ok) {
      const virtualStats: StatItem[] = [];
      const selectedStatIds: string[] = [];
      const values: Record<string, number> = {};
      const libById = new Map(snapshot.stats.map((s) => [s.id, s]));
      const libByName = new Map(snapshot.stats.map((s) => [s.name.toLowerCase(), s]));

      for (const axis of decoded.state.axes) {
        const matched =
          (axis.id ? libById.get(axis.id) : undefined) ?? libByName.get(axis.name.toLowerCase());
        const id = matched?.id ?? axis.id ?? crypto.randomUUID();
        if (!matched) {
          virtualStats.push({ id, name: axis.name, description: 'Shared sandbox stat' });
        }
        selectedStatIds.push(id);
        values[id] = axis.value;
      }

      const compareSeries: CompareDraftSeries[] = decoded.state.compare.map((item, idx) => {
        const mapValues: Record<string, number> = {};
        selectedStatIds.forEach((statId, aIdx) => {
          mapValues[statId] = item.values[aIdx] ?? decoded.state.scaleMin;
        });
        return {
          id: `shared-compare-${idx}`,
          name: item.name,
          kind: item.name.toLowerCase().includes('average') ? 'clan_avg' : 'compare',
          values: mapValues,
        };
      });

      return {
        chartType: decoded.state.chart,
        playerName: decoded.state.playerName,
        activeSetId: null,
        selectedStatIds,
        virtualStats,
        scaleMin: decoded.state.scaleMin,
        scaleMax: decoded.state.scaleMax,
        ringCount: 5,
        values,
        compareSeries,
        shareError: undefined,
      };
    }
    const fallback = buildStateFromSnapshot(snapshot, null);
    return { ...fallback, shareError: decoded.reason };
  }

  const availableIds = new Set(snapshot.stats.map((s) => s.id));
  const published = snapshot.published;
  if (published) {
    const validIds = published.selectedStatIds.filter((id) => availableIds.has(id));
    if (validIds.length >= STAT_MIN_AXES) {
      return {
        chartType: 'radar',
        playerName: published.playerName,
        activeSetId: published.activeSetId,
        selectedStatIds: validIds.slice(0, snapshot.statAxisMax),
        virtualStats: [],
        scaleMin: published.scaleMin,
        scaleMax: published.scaleMax,
        ringCount: 5,
        values: published.values,
        compareSeries: [],
        shareError: undefined,
      };
    }
  }

  const defaultSet = snapshot.statSets[0];
  const scaleMin = defaultSet?.scaleMin ?? 0;
  const scaleMax = defaultSet?.scaleMax ?? 100;
  const rawIds = defaultSet
    ? defaultSet.statIds.filter((id) => availableIds.has(id))
    : snapshot.stats.map((s) => s.id);
  const selectedStatIds = (
    rawIds.length >= STAT_MIN_AXES ? rawIds : snapshot.stats.map((s) => s.id)
  ).slice(0, snapshot.statAxisMax);

  const values: Record<string, number> = {};
  selectedStatIds.forEach((id, index) => {
    values[id] = defaultSeedValue(scaleMin, scaleMax, index);
  });

  return {
    chartType: 'radar',
    playerName: 'Arata Vanguard',
    activeSetId: defaultSet?.id ?? null,
    selectedStatIds,
    virtualStats: [],
    scaleMin,
    scaleMax,
    ringCount: 5,
    values,
    compareSeries: [],
    shareError: undefined,
  };
}

export function StatsLabPage() {
  const dataLayer = useDataLayer();
  const session = useSession();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((state) => state.push);
  const [searchParams, setSearchParams] = useSearchParams();

  const isAdmin = session?.claims.tier === 'admin';
  const chartSvgRef = useRef<SVGSVGElement | null>(null);
  const debounceTimerRef = useRef<number | undefined>(undefined);
  const hydratedRef = useRef(false);
  const dirtyRef = useRef(false);

  const [draft, setDraft] = useState<LabDraftState | null>(null);
  const [controlTab, setControlTab] = useState<ControlTabId>('values');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'pending' | 'saved' | 'error'>('idle');
  const [exporting, setExporting] = useState(false);
  const [deletedUndo, setDeletedUndo] = useState<{ stat: StatItem; wasSelected: boolean } | null>(
    null,
  );

  const statsQuery = useQuery({
    queryKey: ['stats-lab', dataLayer.mode],
    queryFn: async () => {
      const result = await dataLayer.data.readStatsLabData();
      if (!result.ok) throw new Error(result.error.message);
      return result.value;
    },
  });

  useEffect(() => {
    if (!statsQuery.data || hydratedRef.current) return;
    hydratedRef.current = true;
    const rawShare = searchParams.get('s');
    const initial = buildStateFromSnapshot(statsQuery.data, rawShare);
    setDraft(initial);
    if (initial.shareError) {
      pushToast(initial.shareError, 'danger');
    } else if (rawShare) {
      pushToast('Loaded shared Stats Lab configuration', 'info');
    }
  }, [statsQuery.data, searchParams, pushToast]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== undefined) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const maxAxes = statsQuery.data?.statAxisMax ?? 8;
  const libraryStats = useMemo(() => {
    const dbStats = statsQuery.data?.stats ?? [];
    if (!draft || draft.virtualStats.length === 0) return dbStats;
    const seen = new Set(dbStats.map((s) => s.id));
    return [...dbStats, ...draft.virtualStats.filter((s) => !seen.has(s.id))];
  }, [statsQuery.data?.stats, draft]);

  const selectedStats = useMemo(() => {
    if (!draft) return [];
    const byId = new Map(libraryStats.map((s) => [s.id, s]));
    return draft.selectedStatIds
      .map((id) => byId.get(id))
      .filter((s): s is StatItem => s !== undefined);
  }, [draft, libraryStats]);

  function schedulePublishedSave(nextDraft: LabDraftState) {
    if (!isAdmin || !session || !statsQuery.data) return;
    if (debounceTimerRef.current !== undefined) {
      window.clearTimeout(debounceTimerRef.current);
    }

    const dbStatIds = new Set(statsQuery.data.stats.map((s) => s.id));
    const persistIds = nextDraft.selectedStatIds.filter((id) => dbStatIds.has(id));
    if (persistIds.length < STAT_MIN_AXES) return;

    const cleanName = playerNameSchema.safeParse(nextDraft.playerName);
    const safePlayerName = cleanName.success ? cleanName.data : 'Arata Vanguard';

    setSaveState('pending');
    debounceTimerRef.current = window.setTimeout(async () => {
      const clampedValues: Record<string, number> = {};
      for (const id of persistIds) {
        clampedValues[id] = clampValue(
          nextDraft.values[id] ?? nextDraft.scaleMin,
          nextDraft.scaleMin,
          nextDraft.scaleMax,
        );
      }

      const result = await dataLayer.data.dispatchAdminAction(session.token, {
        action: 'statsLab.savePublished',
        payload: {
          activeSetId: nextDraft.activeSetId,
          selectedStatIds: persistIds.slice(0, STAT_ABSOLUTE_MAX_AXES),
          scaleMin: nextDraft.scaleMin,
          scaleMax: nextDraft.scaleMax,
          values: clampedValues,
          playerName: safePlayerName,
        },
      });

      setSaveState(result.ok ? 'saved' : 'error');
      if (!result.ok) pushToast(result.error.message, 'danger');
    }, 400);
  }

  function updateDraft(updater: (prev: LabDraftState) => LabDraftState, persist = true) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      if (persist) {
        dirtyRef.current = true;
        schedulePublishedSave(next);
      }
      return next;
    });
  }

  async function dispatchAndRefresh(action: AdminAction, successMessage: string): Promise<boolean> {
    if (!session) return false;
    const result = await dataLayer.data.dispatchAdminAction(session.token, action);
    if (!result.ok) {
      pushToast(result.error.message, 'danger');
      return false;
    }
    await queryClient.invalidateQueries({ queryKey: ['stats-lab'] });
    pushToast(successMessage, 'success');
    return true;
  }

  async function handleExport(aspect: ShareCardAspect) {
    if (!draft || !chartSvgRef.current) return;
    setExporting(true);
    try {
      const statIds = selectedStats.map((s) => s.id);
      const score = computeCompositeScore(draft.values, statIds, draft.scaleMin, draft.scaleMax);
      const grade = previewGradeLetter(score);
      const chartLabel = CHART_TABS.find((t) => t.id === draft.chartType)?.label ?? 'Stats';
      const exported = await exportShareCardPng({
        aspect,
        svgElement: chartSvgRef.current,
        playerName: draft.playerName || 'Arata Vanguard',
        chartLabel,
        compositeScore: score,
        gradeLabel: grade,
      });
      triggerPngDownload(exported.dataUrl, exported.fileName);
      pushToast(`Exported ${aspect} PNG share card`, 'success');
    } catch (error) {
      pushToast(error instanceof Error ? error.message : 'Export failed', 'danger');
    } finally {
      setExporting(false);
    }
  }

  async function handleCopyShareLink() {
    if (!draft) return;
    const cleanName = playerNameSchema.safeParse(draft.playerName);
    const encoded = encodeStatsLabShareState({
      chart: draft.chartType,
      playerName: cleanName.success ? cleanName.data : 'Arata Vanguard',
      scaleMin: draft.scaleMin,
      scaleMax: draft.scaleMax,
      axes: selectedStats.map((stat) => ({
        id: stat.id,
        name: stat.name,
        value: draft.values[stat.id] ?? draft.scaleMin,
      })),
      compare: draft.compareSeries.map((series) => ({
        name: series.name,
        values: selectedStats.map((stat) => series.values[stat.id] ?? draft.scaleMin),
      })),
    });

    const url = `${window.location.origin}${window.location.pathname}?s=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      pushToast('Copied shareable Stats Lab link', 'success');
    } catch {
      setSearchParams({ s: encoded }, { replace: true });
      pushToast('Encoded share state into the address bar URL', 'info');
    }
  }

  if (statsQuery.isLoading || !draft) {
    return (
      <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-sm text-ash">
        Loading Stats Lab...
      </div>
    );
  }

  if (statsQuery.isError || !statsQuery.data) {
    return (
      <EmptyState
        title="Stats Lab Unavailable"
        description={
          statsQuery.error instanceof Error ? statsQuery.error.message : 'Could not load stats.'
        }
      />
    );
  }

  const activeIds = selectedStats.map((s) => s.id);
  const topStats = findTopStatIds(draft.values, activeIds, draft.scaleMin);
  const compositeScore = computeCompositeScore(
    draft.values,
    activeIds,
    draft.scaleMin,
    draft.scaleMax,
  );
  const gradePreview = previewGradeLetter(compositeScore);

  const chartSeries: ChartSeries[] = [
    {
      id: 'primary',
      name: draft.playerName || 'Player',
      values: draft.values,
      kind: 'primary',
    },
    ...draft.compareSeries.map((series) => ({
      id: series.id,
      name: series.name,
      values: series.values,
      kind: series.kind,
    })),
  ];

  const controlsBody = (
    <div className="space-y-4">
      <Tabs
        label="Control sections"
        items={CONTROL_TABS}
        value={controlTab}
        onChange={setControlTab}
        compact
      />

      {controlTab === 'values' ? (
        <div className="space-y-3">
          <Field
            label="Player / Profile Name"
            name="statsLabPlayerName"
            value={draft.playerName}
            maxLength={32}
            onChange={(event) =>
              updateDraft((prev) => ({ ...prev, playerName: event.target.value }))
            }
          />

          <div className="space-y-2.5">
            {selectedStats.map((stat) => (
              <SyncedStatInput
                key={stat.id}
                name={stat.name}
                description={stat.description}
                value={draft.values[stat.id] ?? draft.scaleMin}
                min={draft.scaleMin}
                max={draft.scaleMax}
                isTopStat={topStats.has(stat.id)}
                onChange={(nextValue) =>
                  updateDraft((prev) => ({
                    ...prev,
                    values: { ...prev.values, [stat.id]: nextValue },
                  }))
                }
              />
            ))}
          </div>
        </div>
      ) : null}

      {controlTab === 'axes' ? (
        <AxesPanel
          libraryStats={libraryStats}
          selectedStatIds={draft.selectedStatIds}
          maxAxes={maxAxes}
          isAdmin={isAdmin}
          onChangeSelection={(nextIds) =>
            updateDraft((prev) => {
              const nextValues = { ...prev.values };
              for (const id of nextIds) {
                if (nextValues[id] === undefined) {
                  nextValues[id] = clampValue(
                    Math.round((prev.scaleMin + prev.scaleMax) / 2),
                    prev.scaleMin,
                    prev.scaleMax,
                  );
                }
              }
              return { ...prev, selectedStatIds: nextIds, values: nextValues };
            })
          }
          onCreateStat={
            isAdmin
              ? async ({ name, description }) => {
                  const id = crypto.randomUUID();
                  return dispatchAndRefresh(
                    { action: 'stats.create', payload: { id, name, description } },
                    `Created stat "${name}"`,
                  );
                }
              : undefined
          }
          onUpdateStat={
            isAdmin
              ? async (payload) =>
                  dispatchAndRefresh(
                    { action: 'stats.update', payload },
                    `Updated stat "${payload.name}"`,
                  )
              : undefined
          }
          onDeleteStat={
            isAdmin
              ? async (stat) => {
                  const wasSelected = draft.selectedStatIds.includes(stat.id);
                  if (wasSelected && draft.selectedStatIds.length <= STAT_MIN_AXES) {
                    pushToast(`Select another axis before deleting "${stat.name}"`, 'danger');
                    return;
                  }
                  const ok = await dispatchAndRefresh(
                    { action: 'stats.delete', payload: { id: stat.id } },
                    `Deleted "${stat.name}"`,
                  );
                  if (ok) {
                    setDeletedUndo({ stat, wasSelected });
                    if (wasSelected) {
                      updateDraft((prev) => ({
                        ...prev,
                        selectedStatIds: prev.selectedStatIds.filter((id) => id !== stat.id),
                      }));
                    }
                    window.setTimeout(() => {
                      setDeletedUndo((curr) => (curr?.stat.id === stat.id ? null : curr));
                    }, 10_000);
                  }
                }
              : undefined
          }
        />
      ) : null}

      {controlTab === 'compare' ? (
        <ComparePanel
          selectedStats={selectedStats}
          scaleMin={draft.scaleMin}
          scaleMax={draft.scaleMax}
          compareSeries={draft.compareSeries}
          onAddCompare={(kind) => {
            const count = draft.compareSeries.length;
            const nextValues: Record<string, number> = {};
            selectedStats.forEach((stat, index) => {
              nextValues[stat.id] =
                kind === 'clan_avg'
                  ? clampValue(
                      Math.round((draft.scaleMin + draft.scaleMax) * 0.65),
                      draft.scaleMin,
                      draft.scaleMax,
                    )
                  : defaultSeedValue(draft.scaleMin, draft.scaleMax, index + 3);
            });
            updateDraft(
              (prev) => ({
                ...prev,
                compareSeries: [
                  ...prev.compareSeries,
                  {
                    id: crypto.randomUUID(),
                    name:
                      kind === 'clan_avg' ? 'Clan Average' : `Player ${count === 0 ? 'B' : 'C'}`,
                    kind,
                    values: nextValues,
                  },
                ],
              }),
              false,
            );
          }}
          onUpdateSeriesName={(id, name) =>
            updateDraft(
              (prev) => ({
                ...prev,
                compareSeries: prev.compareSeries.map((item) =>
                  item.id === id ? { ...item, name } : item,
                ),
              }),
              false,
            )
          }
          onUpdateSeriesValue={(id, statId, value) =>
            updateDraft(
              (prev) => ({
                ...prev,
                compareSeries: prev.compareSeries.map((item) =>
                  item.id === id ? { ...item, values: { ...item.values, [statId]: value } } : item,
                ),
              }),
              false,
            )
          }
          onRemoveSeries={(id) =>
            updateDraft(
              (prev) => ({
                ...prev,
                compareSeries: prev.compareSeries.filter((item) => item.id !== id),
              }),
              false,
            )
          }
        />
      ) : null}

      {controlTab === 'sets' ? (
        <SetsPanel
          statSets={statsQuery.data.statSets}
          activeSetId={draft.activeSetId}
          scaleMin={draft.scaleMin}
          scaleMax={draft.scaleMax}
          maxAxes={maxAxes}
          isAdmin={isAdmin}
          onApplyScale={(nextMin, nextMax) =>
            updateDraft((prev) => {
              const clampedValues: Record<string, number> = {};
              for (const id of prev.selectedStatIds) {
                clampedValues[id] = clampValue(prev.values[id] ?? nextMin, nextMin, nextMax);
              }
              return {
                ...prev,
                scaleMin: nextMin,
                scaleMax: nextMax,
                values: clampedValues,
                compareSeries: prev.compareSeries.map((series) => {
                  const mapped: Record<string, number> = {};
                  for (const id of prev.selectedStatIds) {
                    mapped[id] = clampValue(series.values[id] ?? nextMin, nextMin, nextMax);
                  }
                  return { ...series, values: mapped };
                }),
              };
            })
          }
          onLoadSet={(set: StatSet) => {
            const validIds = set.statIds
              .filter((id) => libraryStats.some((s) => s.id === id))
              .slice(0, maxAxes);
            if (validIds.length < STAT_MIN_AXES) {
              pushToast('This set needs at least 3 valid stats in the library', 'danger');
              return;
            }
            updateDraft((prev) => {
              const nextValues: Record<string, number> = {};
              validIds.forEach((id, index) => {
                const existing = prev.values[id];
                nextValues[id] =
                  existing !== undefined
                    ? clampValue(existing, set.scaleMin, set.scaleMax)
                    : defaultSeedValue(set.scaleMin, set.scaleMax, index);
              });
              return {
                ...prev,
                activeSetId: set.id,
                selectedStatIds: validIds,
                scaleMin: set.scaleMin,
                scaleMax: set.scaleMax,
                values: nextValues,
              };
            });
            pushToast(`Loaded stat set "${set.name}"`, 'info');
          }}
          onSaveSet={
            isAdmin
              ? async (name, id) =>
                  dispatchAndRefresh(
                    {
                      action: 'statSets.upsert',
                      payload: {
                        ...(id ? { id } : {}),
                        name,
                        statIds: draft.selectedStatIds.slice(0, maxAxes),
                        scaleMin: draft.scaleMin,
                        scaleMax: draft.scaleMax,
                      },
                    },
                    `Saved stat set "${name}"`,
                  )
              : undefined
          }
          onDeleteSet={
            isAdmin
              ? async (id) => {
                  await dispatchAndRefresh(
                    { action: 'statSets.delete', payload: { id } },
                    'Deleted stat set',
                  );
                }
              : undefined
          }
          onUpdateMaxAxes={
            isAdmin
              ? async (nextMax) => {
                  const ok = await dispatchAndRefresh(
                    {
                      action: 'settings.updateStatAxisMax',
                      payload: { statAxisMax: nextMax },
                    },
                    `Updated maximum chart axes to ${nextMax}`,
                  );
                  if (ok && draft.selectedStatIds.length > nextMax) {
                    updateDraft((prev) => ({
                      ...prev,
                      selectedStatIds: prev.selectedStatIds.slice(0, nextMax),
                    }));
                  }
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );

  return (
    <div className="space-y-5">
      {!isAdmin ? (
        <div
          role="status"
          data-testid="sandbox-banner"
          className="clip-corners clip-corners-sm flex flex-wrap items-center justify-between gap-3 border-2 border-crimson bg-charcoal px-4 py-2.5 text-xs font-bold tracking-[0.14em] text-bone uppercase"
        >
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 shrink-0 text-gold" aria-hidden="true" />
            <span>SANDBOX — NOTHING IS SAVED</span>
          </div>
          <span className="text-ash">Changes remain local to your browser tab</span>
        </div>
      ) : null}

      {draft.shareError ? (
        <div
          role="alert"
          data-testid="share-link-error"
          className="clip-corners clip-corners-sm border-2 border-crimson bg-ink px-4 py-3 text-xs font-semibold text-crimson-text"
        >
          Invalid share link ignored: {draft.shareError}
        </div>
      ) : null}

      {deletedUndo ? (
        <div
          role="status"
          data-testid="undo-delete-banner"
          className="clip-corners clip-corners-sm flex flex-wrap items-center justify-between gap-3 border-2 border-gold bg-charcoal px-4 py-2.5 text-sm text-bone"
        >
          <span>Deleted &quot;{deletedUndo.stat.name}&quot;. Undo within 10 seconds.</span>
          <Button
            variant="secondary"
            size="sm"
            leadingIcon={<Undo2 className="h-4 w-4" />}
            onClick={async () => {
              const target = deletedUndo;
              setDeletedUndo(null);
              const ok = await dispatchAndRefresh(
                {
                  action: 'stats.create',
                  payload: {
                    id: target.stat.id,
                    name: target.stat.name,
                    description: target.stat.description,
                  },
                },
                `Restored "${target.stat.name}"`,
              );
              if (ok && target.wasSelected && draft.selectedStatIds.length < maxAxes) {
                updateDraft((prev) => ({
                  ...prev,
                  selectedStatIds: [...prev.selectedStatIds, target.stat.id],
                }));
              }
            }}
          >
            Undo Delete
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-start">
        <section aria-label="Stats Lab Chart Canvas" className="crimson-offset min-w-0">
          <div className="clip-corners clip-corners-lg border-2 border-ink bg-charcoal p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b-2 border-ink pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="crimson">Stats Lab</Badge>
                  <Badge variant="gold">
                    Preview {gradePreview} · {compositeScore.toFixed(1)}%
                  </Badge>
                  {isAdmin ? (
                    <Badge variant={saveState === 'error' ? 'crimson' : 'outline'}>
                      {saveState === 'pending'
                        ? 'Saving...'
                        : saveState === 'saved'
                          ? 'Saved'
                          : saveState === 'error'
                            ? 'Save Failed'
                            : 'Published View'}
                    </Badge>
                  ) : null}
                </div>
                <h1 className="mt-2 text-3xl text-bone sm:text-5xl">
                  {(draft.playerName || 'ARATA VANGUARD').toUpperCase()}
                </h1>
              </div>

              {draft.chartType === 'radar' || draft.chartType === 'polar' ? (
                <div className="w-28">
                  <NumberField
                    label="Rings"
                    value={draft.ringCount}
                    min={2}
                    max={10}
                    onChange={(next) =>
                      updateDraft((prev) => ({ ...prev, ringCount: next }), false)
                    }
                  />
                </div>
              ) : null}
            </div>

            <div className="mb-4">
              <Tabs
                label="Chart visualization mode"
                items={CHART_TABS}
                value={draft.chartType}
                onChange={(next) => updateDraft((prev) => ({ ...prev, chartType: next }), false)}
                compact
              />
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <ChartLegend series={chartSeries} />
              <span className="tabular text-xs text-ash">
                Scale {draft.scaleMin}–{draft.scaleMax} · {selectedStats.length}/{maxAxes} axes
              </span>
            </div>

            <div className="clip-corners clip-corners-sm border-2 border-ink bg-ink/85 p-2 sm:p-4">
              {draft.chartType === 'radar' ? (
                <RadarChart
                  svgRef={chartSvgRef}
                  stats={selectedStats}
                  values={draft.values}
                  scale={{ min: draft.scaleMin, max: draft.scaleMax }}
                  series={chartSeries}
                  playerName={draft.playerName}
                  ringCount={draft.ringCount}
                />
              ) : null}

              {draft.chartType === 'polar' ? (
                <PolarAreaChart
                  svgRef={chartSvgRef}
                  stats={selectedStats}
                  values={draft.values}
                  scale={{ min: draft.scaleMin, max: draft.scaleMax }}
                  series={chartSeries}
                  playerName={draft.playerName}
                  ringCount={draft.ringCount}
                />
              ) : null}

              {draft.chartType === 'horizontal-bars' ? (
                <HorizontalBarsChart
                  svgRef={chartSvgRef}
                  stats={selectedStats}
                  values={draft.values}
                  scale={{ min: draft.scaleMin, max: draft.scaleMax }}
                  series={chartSeries}
                  playerName={draft.playerName}
                />
              ) : null}

              {draft.chartType === 'column-bars' ? (
                <ColumnBarsChart
                  svgRef={chartSvgRef}
                  stats={selectedStats}
                  values={draft.values}
                  scale={{ min: draft.scaleMin, max: draft.scaleMax }}
                  series={chartSeries}
                  playerName={draft.playerName}
                />
              ) : null}

              {draft.chartType === 'hex-card' ? (
                <HexPlayerCard
                  svgRef={chartSvgRef}
                  stats={selectedStats}
                  values={draft.values}
                  scale={{ min: draft.scaleMin, max: draft.scaleMax }}
                  series={chartSeries}
                  playerName={draft.playerName}
                />
              ) : null}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<Share2 className="h-4 w-4" />}
                onClick={() => void handleCopyShareLink()}
              >
                Copy Share Link
              </Button>

              <Button
                variant="primary"
                size="sm"
                disabled={exporting}
                leadingIcon={<Download className="h-4 w-4" />}
                onClick={() => void handleExport('16:9')}
              >
                Export 16:9
              </Button>

              <Button
                variant="secondary"
                size="sm"
                disabled={exporting}
                leadingIcon={<Download className="h-4 w-4" />}
                onClick={() => void handleExport('1:1')}
              >
                Export 1:1
              </Button>

              <Button
                variant="ghost"
                size="sm"
                leadingIcon={<RotateCcw className="h-4 w-4" />}
                onClick={() => {
                  if (!statsQuery.data) return;
                  setSearchParams({}, { replace: true });
                  setDraft(buildStateFromSnapshot(statsQuery.data, null));
                  setSaveState('idle');
                  pushToast('Reset to published baseline', 'info');
                }}
              >
                Reset
              </Button>

              <div className="w-full pt-1 lg:hidden">
                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  leadingIcon={<SlidersHorizontal className="h-4 w-4" />}
                  onClick={() => setDrawerOpen(true)}
                >
                  Open Sliders &amp; Axes ({selectedStats.length}/{maxAxes})
                </Button>
              </div>
            </div>
          </div>
        </section>

        <aside aria-label="Stats Lab Controls" className="crimson-offset-deep hidden lg:block">
          <div className="clip-corners border-2 border-ink bg-charcoal p-5">
            {drawerOpen ? null : controlsBody}
          </div>
        </aside>
      </div>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="Stats Lab Controls">
        {controlsBody}
      </Drawer>
    </div>
  );
}
