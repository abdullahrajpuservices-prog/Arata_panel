import { useState, type FormEvent } from 'react';
import { FolderOpen, Save, Trash2 } from 'lucide-react';
import {
  STAT_ABSOLUTE_MAX_AXES,
  STAT_MIN_AXES,
  statSetNameSchema,
  type StatSet,
} from '@shared/contracts.ts';
import { Button } from '@/components/ui/Button.tsx';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { NumberField } from '@/components/ui/NumberField.tsx';
import { SCALE_PRESETS, validateScaleRange } from '@/lib/scale/index.ts';

export interface SetsPanelProps {
  statSets: readonly StatSet[];
  activeSetId: string | null;
  scaleMin: number;
  scaleMax: number;
  maxAxes: number;
  isAdmin: boolean;
  onApplyScale: (min: number, max: number) => void;
  onLoadSet: (set: StatSet) => void;
  onSaveSet?: ((name: string, id?: string) => Promise<boolean>) | undefined;
  onDeleteSet?: ((id: string) => Promise<void>) | undefined;
  onUpdateMaxAxes?: ((nextMax: number) => Promise<void>) | undefined;
}

export function SetsPanel({
  statSets,
  activeSetId,
  scaleMin,
  scaleMax,
  maxAxes,
  isAdmin,
  onApplyScale,
  onLoadSet,
  onSaveSet,
  onDeleteSet,
  onUpdateMaxAxes,
}: SetsPanelProps) {
  const [customMin, setCustomMin] = useState(scaleMin);
  const [customMax, setCustomMax] = useState(scaleMax);
  const [scaleError, setScaleError] = useState<string | undefined>(undefined);

  const [newSetName, setNewSetName] = useState('');
  const [setError, setSetError] = useState<string | undefined>(undefined);
  const [deletingSet, setDeletingSet] = useState<StatSet | null>(null);
  const [axisLimitDraft, setAxisLimitDraft] = useState(maxAxes);

  function handleCustomScaleApply(event: FormEvent) {
    event.preventDefault();
    const check = validateScaleRange(customMin, customMax);
    if (!check.ok) {
      setScaleError(check.message);
      return;
    }
    setScaleError(undefined);
    onApplyScale(check.min, check.max);
  }

  async function handleCreateSet(event: FormEvent) {
    event.preventDefault();
    if (!onSaveSet) return;
    const parsed = statSetNameSchema.safeParse(newSetName);
    if (!parsed.success) {
      setSetError(parsed.error.issues[0]?.message ?? 'Invalid set name');
      return;
    }
    setSetError(undefined);
    const ok = await onSaveSet(parsed.data);
    if (ok) setNewSetName('');
  }

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <span className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Scale Presets & Bounds
        </span>
        <div className="flex flex-wrap gap-2">
          {SCALE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              variant={scaleMin === preset.min && scaleMax === preset.max ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setCustomMin(preset.min);
                setCustomMax(preset.max);
                setScaleError(undefined);
                onApplyScale(preset.min, preset.max);
              }}
            >
              {preset.label}
            </Button>
          ))}
        </div>

        <form
          onSubmit={handleCustomScaleApply}
          className="grid grid-cols-[1fr_1fr_auto] items-end gap-2"
        >
          <NumberField
            label="Min"
            value={customMin}
            min={-1000}
            max={9999}
            onChange={setCustomMin}
          />
          <NumberField
            label="Max"
            value={customMax}
            min={-999}
            max={10000}
            onChange={setCustomMax}
          />
          <Button type="submit" variant="secondary" size="sm">
            Apply
          </Button>
        </form>
        {scaleError ? (
          <p role="alert" className="m-0 text-xs font-semibold text-crimson-text">
            {scaleError}
          </p>
        ) : null}
      </div>

      <div className="space-y-2.5 border-t-2 border-ink pt-4">
        <span className="block text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Saved Stat Sets
        </span>

        {statSets.length === 0 ? (
          <p className="m-0 text-xs text-ash/80">No stat sets saved yet.</p>
        ) : (
          <div className="space-y-2">
            {statSets.map((set) => {
              const isActive = set.id === activeSetId;
              return (
                <div
                  key={set.id}
                  className={`clip-corners clip-corners-sm flex items-center justify-between gap-2 border-2 px-3 py-2 ${
                    isActive ? 'border-gold bg-ink' : 'border-ink bg-slate'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="m-0 truncate text-sm font-bold text-bone uppercase">{set.name}</p>
                    <p className="tabular m-0 text-[11px] text-ash">
                      {set.statIds.length} axes · {set.scaleMin}–{set.scaleMax}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant={isActive ? 'primary' : 'secondary'}
                      size="sm"
                      leadingIcon={<FolderOpen className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setCustomMin(set.scaleMin);
                        setCustomMax(set.scaleMax);
                        onLoadSet(set);
                      }}
                    >
                      Load
                    </Button>
                    {isAdmin && onSaveSet ? (
                      <IconButton
                        label={`Overwrite ${set.name} with current axes`}
                        variant="ghost"
                        onClick={() => void onSaveSet(set.name, set.id)}
                      >
                        <Save className="h-4 w-4 text-gold" aria-hidden="true" />
                      </IconButton>
                    ) : null}
                    {isAdmin && onDeleteSet ? (
                      <IconButton
                        label={`Delete ${set.name}`}
                        variant="ghost"
                        onClick={() => setDeletingSet(set)}
                      >
                        <Trash2 className="h-4 w-4 text-crimson-text" aria-hidden="true" />
                      </IconButton>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {isAdmin && onSaveSet ? (
          <form onSubmit={handleCreateSet} noValidate className="mt-3 flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Field
                label="Save Current Axes As Set"
                name="newStatSetName"
                placeholder="e.g. War Roster"
                value={newSetName}
                onChange={(event) => setNewSetName(event.target.value)}
                error={setError}
                maxLength={40}
              />
            </div>
            <Button type="submit" size="sm" leadingIcon={<Save className="h-3.5 w-3.5" />}>
              Save
            </Button>
          </form>
        ) : null}
      </div>

      {isAdmin && onUpdateMaxAxes ? (
        <div className="space-y-2 border-t-2 border-ink pt-4">
          <span className="block text-xs font-semibold tracking-[0.14em] text-gold uppercase">
            Admin Axis Limit ({STAT_MIN_AXES}–{STAT_ABSOLUTE_MAX_AXES})
          </span>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <NumberField
                label="Maximum Axes"
                value={axisLimitDraft}
                min={STAT_MIN_AXES}
                max={STAT_ABSOLUTE_MAX_AXES}
                onChange={setAxisLimitDraft}
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void onUpdateMaxAxes(axisLimitDraft)}
            >
              Update Limit
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={deletingSet !== null}
        title="Delete Stat Set"
        description={deletingSet ? `Delete the template "${deletingSet.name}"?` : ''}
        confirmLabel="Delete Set"
        onCancel={() => setDeletingSet(null)}
        onConfirm={async () => {
          if (!deletingSet || !onDeleteSet) return;
          const id = deletingSet.id;
          setDeletingSet(null);
          await onDeleteSet(id);
        }}
      />
    </div>
  );
}
