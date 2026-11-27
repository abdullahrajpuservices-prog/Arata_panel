import { useMemo, useState, type FormEvent } from 'react';
import { Edit3, Plus, Save, SlidersHorizontal, Trash2, TrendingUp } from 'lucide-react';
import { Link } from 'react-router';
import {
  DEFAULT_GRADE_BANDS,
  periodKeySchema,
  periodScopeSchema,
  resultDirectionSchema,
  resultFieldNameSchema,
  resultFieldTypeSchema,
  resultUnitSchema,
  type DropdownOption,
  type GradeBand,
  type PeriodScope,
  type ResultDirection,
  type ResultField,
  type ResultFieldType,
} from '@shared/contracts.ts';
import { Badge } from '@/components/ui/Badge.tsx';
import { Button } from '@/components/ui/Button.tsx';
import { Dialog } from '@/components/ui/Dialog.tsx';
import { EmptyState } from '@/components/ui/EmptyState.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { NumberField } from '@/components/ui/NumberField.tsx';
import { Select } from '@/components/ui/Select.tsx';
import { Tabs, type TabItem } from '@/components/ui/Tabs.tsx';
import { Toggle } from '@/components/ui/Toggle.tsx';
import { useToastStore } from '@/components/ui/toast-store.ts';
import { useSession } from '@/features/auth/session-store.ts';
import {
  getAvailablePeriods,
  useAdminActionMutation,
  usePanelData,
} from '@/features/shared/usePanelData.ts';
import { computeMemberGrade, gradeBadgeVariant, validateGradeBands } from '@/lib/grading/index.ts';
import { PeriodTrendChart, type PeriodTrendPoint } from './PeriodTrendChart.tsx';

type ResultsTab = 'entry' | 'fields' | 'bands' | 'trends';

interface DraftCellValue {
  numeric: string;
  text: string;
}

export function ResultsPage() {
  const session = useSession();
  const isAdmin = session?.claims.tier === 'admin' && !session.claims.mustChangePassword;
  const panelQuery = usePanelData();
  const actionMutation = useAdminActionMutation();
  const pushToast = useToastStore((state) => state.push);

  const [tab, setTab] = useState<ResultsTab>('entry');
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [customPeriodInput, setCustomPeriodInput] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [draftCells, setDraftCells] = useState<Record<string, Record<string, DraftCellValue>>>({});

  const [fieldDialogOpen, setFieldDialogOpen] = useState(false);
  const [editingField, setEditingField] = useState<ResultField | null>(null);
  const [bandDrafts, setBandDrafts] = useState<GradeBand[] | null>(null);

  const data = panelQuery.data;

  const periods = useMemo(
    () => getAvailablePeriods(data?.results ?? [], '2026-W48'),
    [data?.results],
  );
  const activePeriod = selectedPeriod || periods[0] || '2026-W48';
  const activeMember =
    data?.members.find((m) => m.id === selectedMemberId) ?? data?.members[0] ?? null;

  const activeBands = useMemo(
    () => bandDrafts ?? data?.gradeBands ?? [...DEFAULT_GRADE_BANDS],
    [bandDrafts, data?.gradeBands],
  );

  const trendPoints = useMemo((): PeriodTrendPoint[] => {
    if (!data || !activeMember) return [];
    const chronological = [...periods].reverse();
    return chronological.map((periodKey) => {
      const memberEntries = data.results.filter(
        (r) => r.memberId === activeMember.id && r.periodKey === periodKey,
      );
      const memberComputed = computeMemberGrade(data.resultFields, memberEntries, activeBands);

      const clanScores: number[] = [];
      for (const m of data.members) {
        const mEntries = data.results.filter(
          (r) => r.memberId === m.id && r.periodKey === periodKey,
        );
        const res = computeMemberGrade(data.resultFields, mEntries, activeBands);
        if (res.score !== null) clanScores.push(res.score);
      }

      const clanAverage =
        clanScores.length > 0
          ? Math.round((clanScores.reduce((a, b) => a + b, 0) / clanScores.length) * 10) / 10
          : null;

      return {
        periodKey,
        memberScore: memberComputed.score,
        clanAverage,
      };
    });
  }, [data, activeMember, periods, activeBands]);

  if (panelQuery.isLoading) {
    return (
      <div className="clip-corners border-2 border-ink bg-charcoal p-8 text-sm text-ash">
        Loading clan results...
      </div>
    );
  }

  if (!data) {
    return <EmptyState title="Results Unavailable" description="Unable to load results data." />;
  }

  if (!isAdmin && !data.settings.visitorVisibility.results) {
    return (
      <EmptyState
        title="Results Are Private"
        description="The clan admin has restricted public visibility of member performance metrics."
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

  const tabs: TabItem<ResultsTab>[] = [
    { id: 'entry', label: 'Period Results', icon: <Save className="h-4 w-4" /> },
    ...(isAdmin
      ? [
          {
            id: 'fields' as const,
            label: 'Fields & Weights',
            icon: <SlidersHorizontal className="h-4 w-4" />,
          },
          { id: 'bands' as const, label: 'Grade Bands' },
        ]
      : []),
    { id: 'trends', label: 'Trends', icon: <TrendingUp className="h-4 w-4" /> },
  ];

  const batchScopeKey = activeMember ? `${activeMember.id}:${activePeriod}` : '';
  const localOverrides = draftCells[batchScopeKey] ?? {};

  function getCellState(field: ResultField): DraftCellValue {
    const override = localOverrides[field.id];
    if (override) return override;
    if (!activeMember) return { numeric: '', text: '' };
    const saved = data?.results.find(
      (r) =>
        r.memberId === activeMember.id && r.fieldId === field.id && r.periodKey === activePeriod,
    );
    return {
      numeric:
        saved?.valueNumeric !== null && saved?.valueNumeric !== undefined
          ? String(saved.valueNumeric)
          : '',
      text: saved?.valueText ?? '',
    };
  }

  function updateCell(fieldId: string, next: DraftCellValue) {
    if (!batchScopeKey) return;
    setDraftCells((prev) => ({
      ...prev,
      [batchScopeKey]: {
        ...(prev[batchScopeKey] ?? {}),
        [fieldId]: next,
      },
    }));
  }

  const effectiveEntries = activeMember
    ? data.resultFields.map((field) => {
        const cell = getCellState(field);
        const num =
          cell.numeric.trim().length > 0 && Number.isFinite(Number(cell.numeric))
            ? Number(cell.numeric)
            : null;
        return {
          memberId: activeMember.id,
          fieldId: field.id,
          periodKey: activePeriod,
          periodStart: null,
          periodEnd: null,
          valueNumeric: field.fieldType === 'dropdown' ? null : num,
          valueText: field.fieldType === 'dropdown' ? cell.text.trim() || null : null,
        };
      })
    : [];

  const liveGrade = computeMemberGrade(data.resultFields, effectiveEntries, activeBands);

  async function handleSaveMemberPeriod(event: FormEvent) {
    event.preventDefault();
    if (!activeMember) return;
    await actionMutation.mutateAsync({
      action: 'results.saveBatch',
      payload: {
        memberId: activeMember.id,
        periodKey: activePeriod,
        periodStart: null,
        periodEnd: null,
        entries: effectiveEntries.map((entry) => ({
          fieldId: entry.fieldId,
          valueNumeric: entry.valueNumeric,
          valueText: entry.valueText,
        })),
      },
    });
    pushToast(`Saved ${activeMember.displayName} (${activePeriod})`, 'success');
  }

  function handleApplyCustomPeriod() {
    const parsed = periodKeySchema.safeParse(customPeriodInput);
    if (!parsed.success) {
      pushToast(parsed.error.issues[0]?.message ?? 'Invalid period key', 'danger');
      return;
    }
    setSelectedPeriod(parsed.data);
    setCustomPeriodInput('');
  }

  return (
    <div className="space-y-6">
      <section className="crimson-offset">
        <div className="clip-corners flex flex-wrap items-center justify-between gap-4 border-2 border-ink bg-charcoal p-5 sm:p-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="crimson">Performance &amp; Grading</Badge>
              <Badge variant="gold">
                <span className="tabular">{activePeriod}</span>
              </Badge>
            </div>
            <h1 className="text-4xl text-bone sm:text-5xl">RESULTS &amp; GRADE ENGINE</h1>
          </div>

          {activeMember && liveGrade.grade && liveGrade.score !== null ? (
            <div className="clip-corners clip-corners-sm border-2 border-gold bg-ink px-5 py-3 text-right">
              <p className="m-0 text-[11px] font-semibold tracking-[0.16em] text-ash uppercase">
                {activeMember.displayName} Grade
              </p>
              <p className="tabular m-0 font-display text-4xl text-gold">
                {liveGrade.grade} · {liveGrade.score}%
              </p>
            </div>
          ) : null}
        </div>
      </section>

      <Tabs label="Results sections" items={tabs} value={tab} onChange={setTab} />

      {tab === 'entry' ? (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <form
            onSubmit={handleSaveMemberPeriod}
            className="clip-corners space-y-4 border-2 border-ink bg-charcoal p-5"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Member"
                value={activeMember?.id ?? ''}
                onChange={setSelectedMemberId}
                options={data.members.map((m) => ({ value: m.id, label: m.displayName }))}
              />
              <Select
                label="Period"
                value={activePeriod}
                onChange={setSelectedPeriod}
                options={
                  periods.includes(activePeriod)
                    ? periods.map((p) => ({ value: p, label: p }))
                    : [
                        { value: activePeriod, label: activePeriod },
                        ...periods.map((p) => ({ value: p, label: p })),
                      ]
                }
              />
            </div>

            {isAdmin ? (
              <div className="flex flex-wrap items-end gap-2 border-b border-ink pb-4">
                <div className="min-w-[180px] flex-1">
                  <Field
                    label="New / Custom Period Key"
                    name="customPeriodKey"
                    value={customPeriodInput}
                    onChange={(event) => setCustomPeriodInput(event.target.value)}
                    placeholder="e.g. 2026-W49 or Season-1"
                  />
                </div>
                <Button variant="secondary" size="sm" onClick={handleApplyCustomPeriod}>
                  Switch Period
                </Button>
              </div>
            ) : null}

            {!activeMember ? (
              <p className="text-sm text-ash">Add a clan member first to enter results.</p>
            ) : (
              <div className="space-y-3">
                {data.resultFields.map((field) => {
                  const cell = getCellState(field);
                  return (
                    <div
                      key={field.id}
                      className="flex flex-wrap items-center justify-between gap-3 border-b border-ink pb-3"
                    >
                      <div className="min-w-[180px]">
                        <p className="m-0 text-sm font-bold text-bone">
                          {field.name}{' '}
                          {!field.active ? (
                            <span className="text-xs text-ash/70">(Inactive)</span>
                          ) : null}
                        </p>
                        <p className="tabular m-0 text-xs text-ash">
                          Target: {field.targetValue} {field.unit} · Weight: {field.weight} ·{' '}
                          {field.direction === 'higher_better' ? 'Higher better' : 'Lower better'}
                        </p>
                      </div>

                      {isAdmin ? (
                        field.fieldType === 'boolean' ? (
                          <div className="w-40">
                            <Select
                              label={field.name}
                              hideLabel
                              value={cell.numeric === '' ? 'missing' : cell.numeric}
                              onChange={(val) =>
                                updateCell(field.id, {
                                  numeric: val === 'missing' ? '' : val,
                                  text: '',
                                })
                              }
                              options={[
                                { value: 'missing', label: 'Missing' },
                                { value: '1', label: 'Yes' },
                                { value: '0', label: 'No' },
                              ]}
                            />
                          </div>
                        ) : field.fieldType === 'dropdown' ? (
                          <div className="w-44">
                            <Select
                              label={field.name}
                              hideLabel
                              value={cell.text}
                              onChange={(val) => updateCell(field.id, { numeric: '', text: val })}
                              options={[
                                { value: '', label: 'Missing' },
                                ...field.options.map((opt) => ({
                                  value: opt.label,
                                  label: `${opt.label} (${opt.points} pts)`,
                                })),
                              ]}
                            />
                          </div>
                        ) : (
                          <input
                            type="number"
                            step="any"
                            aria-label={`${field.name} input`}
                            value={cell.numeric}
                            placeholder="Missing"
                            onChange={(event) =>
                              updateCell(field.id, { numeric: event.target.value, text: '' })
                            }
                            className="clip-corners clip-corners-sm tabular min-h-[44px] w-32 border-2 border-ash/35 bg-slate px-3 text-right text-sm font-semibold text-bone focus:border-gold focus:outline-none"
                          />
                        )
                      ) : (
                        <span className="tabular text-sm font-bold text-gold">
                          {field.fieldType === 'boolean'
                            ? cell.numeric === '1'
                              ? 'Yes'
                              : cell.numeric === '0'
                                ? 'No'
                                : 'Missing'
                            : field.fieldType === 'dropdown'
                              ? cell.text || 'Missing'
                              : cell.numeric || 'Missing'}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {isAdmin && activeMember ? (
              <Button type="submit" disabled={actionMutation.isPending} fullWidth>
                {actionMutation.isPending
                  ? 'Saving Batch...'
                  : `Save ${activeMember.displayName} Results`}
              </Button>
            ) : null}
          </form>

          <section className="clip-corners space-y-4 border-2 border-ink bg-charcoal p-5">
            <div className="flex items-center justify-between border-b-2 border-ink pb-3">
              <h2 className="text-2xl text-bone">LIVE SCORE BREAKDOWN</h2>
              <Badge variant={gradeBadgeVariant(liveGrade.grade)}>
                {liveGrade.grade ? `Grade ${liveGrade.grade}` : 'Unscored'}
              </Badge>
            </div>
            <p className="tabular m-0 text-xs text-ash">
              Scored Fields: {liveGrade.scoredCount} / {liveGrade.activeCount} · Missing (excluded):{' '}
              {liveGrade.missingCount}
            </p>
            <div className="space-y-2">
              {liveGrade.breakdowns.map((item) => (
                <div
                  key={item.fieldId}
                  className="flex items-center justify-between border-b border-ink py-2 text-sm"
                >
                  <div>
                    <span className="font-semibold text-bone">{item.fieldName}</span>
                    <span className="tabular ml-2 text-xs text-ash">w={item.weight}</span>
                  </div>
                  <span
                    className={
                      item.missing
                        ? 'text-xs font-semibold text-ash uppercase'
                        : 'tabular font-bold text-gold'
                    }
                  >
                    {item.missing ? 'Missing' : `${item.rawDisplay} · ${item.contributionPoints}%`}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'fields' && isAdmin ? (
        <section className="clip-corners space-y-4 border-2 border-ink bg-charcoal p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl text-bone">
              CONFIGURED RESULT FIELDS ({data.resultFields.length})
            </h2>
            <Button
              size="sm"
              leadingIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingField(null);
                setFieldDialogOpen(true);
              }}
            >
              Add Result Field
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {data.resultFields.map((field) => (
              <div
                key={field.id}
                className="clip-corners clip-corners-sm flex items-start justify-between gap-3 border-2 border-ink bg-slate p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-2xl text-bone uppercase">{field.name}</span>
                    <Badge variant={field.active ? 'gold' : 'outline'}>
                      {field.active ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>
                  <p className="tabular m-0 text-xs text-ash">
                    Type: {field.fieldType} · Weight: {field.weight} · Range: {field.minValue}..
                    {field.maxValue} (Target {field.targetValue}) · {field.direction}
                  </p>
                </div>
                <div className="flex gap-1">
                  <IconButton
                    label={`Edit ${field.name}`}
                    onClick={() => {
                      setEditingField(field);
                      setFieldDialogOpen(true);
                    }}
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Delete ${field.name}`}
                    variant="crimson"
                    onClick={async () => {
                      await actionMutation.mutateAsync({
                        action: 'resultFields.delete',
                        payload: { id: field.id },
                      });
                      pushToast(`Deleted field ${field.name}`, 'info');
                    }}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {tab === 'bands' && isAdmin ? (
        <section className="clip-corners space-y-4 border-2 border-ink bg-charcoal p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl text-bone">GRADE BANDS (S / A / B / C / D)</h2>
              <p className="m-0 text-xs text-ash">
                Minimum percentage required for each rank. Previews update live before saving.
              </p>
            </div>
            <Button
              size="sm"
              onClick={async () => {
                const err = validateGradeBands(activeBands);
                if (err) {
                  pushToast(err, 'danger');
                  return;
                }
                await actionMutation.mutateAsync({
                  action: 'gradeConfig.update',
                  payload: { bands: activeBands },
                });
                setBandDrafts(null);
                pushToast('Grade bands saved', 'success');
              }}
            >
              Save Grade Bands
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            {activeBands.map((band) => (
              <div
                key={band.grade}
                className="clip-corners clip-corners-sm border-2 border-ink bg-slate p-3"
              >
                <p className="m-0 font-display text-3xl text-gold">{band.grade}</p>
                <NumberField
                  label={`Min % for ${band.grade}`}
                  value={band.minScore}
                  min={0}
                  max={100}
                  step={1}
                  disabled={band.grade === 'D'}
                  onChange={(val) =>
                    setBandDrafts(
                      activeBands.map((item) =>
                        item.grade === band.grade ? { ...item, minScore: val } : item,
                      ),
                    )
                  }
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {tab === 'trends' ? (
        <section className="clip-corners space-y-4 border-2 border-ink bg-charcoal p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl text-bone">MEMBER SCORE VS CLAN AVERAGE</h2>
            <div className="w-64">
              <Select
                label="Member"
                value={activeMember?.id ?? ''}
                onChange={setSelectedMemberId}
                options={data.members.map((m) => ({ value: m.id, label: m.displayName }))}
              />
            </div>
          </div>
          {activeMember ? (
            <PeriodTrendChart points={trendPoints} memberLabel={activeMember.displayName} />
          ) : (
            <p className="text-sm text-ash">No active members available.</p>
          )}
        </section>
      ) : null}

      <Dialog
        open={fieldDialogOpen}
        onClose={() => setFieldDialogOpen(false)}
        title={editingField ? `Edit ${editingField.name}` : 'Create Result Field'}
      >
        <ResultFieldFormBody
          key={editingField?.id ?? 'new-field'}
          editingField={editingField}
          submitting={actionMutation.isPending}
          onClose={() => setFieldDialogOpen(false)}
          onSave={async (field) => {
            await actionMutation.mutateAsync({
              action: 'resultFields.upsert',
              payload: field,
            });
            setFieldDialogOpen(false);
            pushToast(`Saved field ${field.name}`, 'success');
          }}
        />
      </Dialog>
    </div>
  );
}

interface ResultFieldFormBodyProps {
  editingField: ResultField | null;
  submitting: boolean;
  onClose: () => void;
  onSave: (field: {
    id?: string | undefined;
    name: string;
    fieldType: ResultFieldType;
    unit: string;
    minValue: number;
    targetValue: number;
    maxValue: number;
    direction: ResultDirection;
    weight: number;
    active: boolean;
    periodScope: PeriodScope;
    options: DropdownOption[];
  }) => Promise<void>;
}

function ResultFieldFormBody({
  editingField,
  submitting,
  onClose,
  onSave,
}: ResultFieldFormBodyProps) {
  const [name, setName] = useState(editingField?.name ?? '');
  const [fieldType, setFieldType] = useState<ResultFieldType>(editingField?.fieldType ?? 'number');
  const [unit, setUnit] = useState(editingField?.unit ?? '');
  const [minValue, setMinValue] = useState(editingField?.minValue ?? 0);
  const [targetValue, setTargetValue] = useState(editingField?.targetValue ?? 10);
  const [maxValue, setMaxValue] = useState(editingField?.maxValue ?? 100);
  const [direction, setDirection] = useState<ResultDirection>(
    editingField?.direction ?? 'higher_better',
  );
  const [weight, setWeight] = useState(editingField?.weight ?? 1);
  const [active, setActive] = useState(editingField?.active ?? true);
  const [periodScope, setPeriodScope] = useState<PeriodScope>(
    editingField?.periodScope ?? 'weekly',
  );
  const [optionsText, setOptionsText] = useState(
    (editingField?.options ?? []).map((o) => `${o.label}:${o.points}`).join(', '),
  );
  const [error, setError] = useState<string | undefined>(undefined);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    const parsedName = resultFieldNameSchema.safeParse(name);
    if (!parsedName.success) {
      setError(parsedName.error.issues[0]?.message ?? 'Invalid field name');
      return;
    }
    const parsedUnit = resultUnitSchema.safeParse(unit);
    if (!parsedUnit.success) {
      setError(parsedUnit.error.issues[0]?.message ?? 'Invalid unit');
      return;
    }
    if (maxValue < minValue) {
      setError('Max value must be greater than or equal to Min value.');
      return;
    }

    const options: DropdownOption[] = [];
    if (fieldType === 'dropdown') {
      for (const token of optionsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)) {
        const [rawLabel, rawPts] = token.split(':');
        const label = rawLabel?.trim() ?? '';
        const points = Number(rawPts?.trim() ?? 0);
        if (!label || !Number.isFinite(points)) {
          setError('Dropdown options must use Label:Points format, separated by commas.');
          return;
        }
        options.push({ label, points });
      }
      if (options.length === 0) {
        setError('Add at least one dropdown option in Label:Points format.');
        return;
      }
    }

    await onSave({
      ...(editingField ? { id: editingField.id } : {}),
      name: parsedName.data,
      fieldType,
      unit: parsedUnit.data,
      minValue,
      targetValue,
      maxValue,
      direction,
      weight,
      active,
      periodScope,
      options,
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="max-h-[72dvh] space-y-3 overflow-y-auto pr-1"
    >
      {error ? (
        <div
          role="alert"
          className="border-2 border-crimson bg-ink px-3 py-2 text-xs text-crimson-text"
        >
          {error}
        </div>
      ) : null}

      <Field
        label="Field Name"
        name="resultFieldName"
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Type"
          value={fieldType}
          onChange={(v) => {
            const p = resultFieldTypeSchema.safeParse(v);
            if (p.success) setFieldType(p.data);
          }}
          options={resultFieldTypeSchema.options.map((t) => ({ value: t, label: t }))}
        />
        <Field
          label="Unit"
          name="resultFieldUnit"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField
          label="Min"
          value={minValue}
          min={-10000}
          max={100000}
          onChange={setMinValue}
        />
        <NumberField
          label="Target"
          value={targetValue}
          min={-10000}
          max={100000}
          onChange={setTargetValue}
        />
        <NumberField
          label="Max"
          value={maxValue}
          min={-10000}
          max={100000}
          onChange={setMaxValue}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Select
          label="Direction"
          value={direction}
          onChange={(v) => {
            const p = resultDirectionSchema.safeParse(v);
            if (p.success) setDirection(p.data);
          }}
          options={[
            { value: 'higher_better', label: 'Higher better' },
            { value: 'lower_better', label: 'Lower better' },
          ]}
        />
        <NumberField
          label="Weight"
          value={weight}
          min={0}
          max={100}
          step={0.1}
          onChange={setWeight}
        />
        <Select
          label="Scope"
          value={periodScope}
          onChange={(v) => {
            const p = periodScopeSchema.safeParse(v);
            if (p.success) setPeriodScope(p.data);
          }}
          options={periodScopeSchema.options.map((s) => ({ value: s, label: s }))}
        />
      </div>

      {fieldType === 'dropdown' ? (
        <Field
          label="Dropdown Options (Label:Points, ...)"
          name="dropdownOptions"
          value={optionsText}
          onChange={(e) => setOptionsText(e.target.value)}
          placeholder="Excellent:100, Solid:75, Poor:30"
        />
      ) : null}

      <Toggle label="Field Active in Grade Engine" checked={active} onChange={setActive} />

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? 'Saving...' : 'Save Field'}
        </Button>
      </div>
    </form>
  );
}
