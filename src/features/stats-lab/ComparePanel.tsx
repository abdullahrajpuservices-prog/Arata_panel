import { Plus, Trash2, Users } from 'lucide-react';
import { MAX_COMPARISON_SERIES, type StatItem } from '@shared/contracts.ts';
import { Button } from '@/components/ui/Button.tsx';
import { Field } from '@/components/ui/Field.tsx';
import { IconButton } from '@/components/ui/IconButton.tsx';
import { SyncedStatInput } from '@/components/ui/SyncedStatInput.tsx';

export interface CompareDraftSeries {
  id: string;
  name: string;
  kind: 'compare' | 'clan_avg';
  values: Record<string, number>;
}

export interface ComparePanelProps {
  selectedStats: readonly StatItem[];
  scaleMin: number;
  scaleMax: number;
  compareSeries: readonly CompareDraftSeries[];
  onAddCompare: (kind: 'compare' | 'clan_avg') => void;
  onUpdateSeriesName: (id: string, name: string) => void;
  onUpdateSeriesValue: (id: string, statId: string, value: number) => void;
  onRemoveSeries: (id: string) => void;
}

export function ComparePanel({
  selectedStats,
  scaleMin,
  scaleMax,
  compareSeries,
  onAddCompare,
  onUpdateSeriesName,
  onUpdateSeriesValue,
  onRemoveSeries,
}: ComparePanelProps) {
  const maxExtra = MAX_COMPARISON_SERIES - 1;
  const canAddMore = compareSeries.length < maxExtra;
  const hasClanAvg = compareSeries.some((item) => item.kind === 'clan_avg');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-[0.14em] text-ash uppercase">
          Overlays ({1 + compareSeries.length} / {MAX_COMPARISON_SERIES} Series)
        </span>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!canAddMore}
            leadingIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => onAddCompare('compare')}
          >
            Player B
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={!canAddMore || hasClanAvg}
            leadingIcon={<Users className="h-3.5 w-3.5" />}
            onClick={() => onAddCompare('clan_avg')}
          >
            Clan Avg
          </Button>
        </div>
      </div>

      {compareSeries.length === 0 ? (
        <p className="m-0 border-2 border-ink bg-slate p-4 text-xs leading-relaxed text-ash">
          Add up to {maxExtra} comparison series. Each overlay uses both a distinct stroke pattern
          and vertex marker so charts remain legible in greyscale.
        </p>
      ) : (
        <div className="space-y-4">
          {compareSeries.map((series) => (
            <div
              key={series.id}
              className="clip-corners clip-corners-sm border-2 border-ink bg-slate p-3"
            >
              <div className="mb-3 flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Field
                    label={series.kind === 'clan_avg' ? 'Clan Average Label' : 'Compare Name'}
                    value={series.name}
                    maxLength={32}
                    onChange={(event) => onUpdateSeriesName(series.id, event.target.value)}
                  />
                </div>
                <IconButton
                  label={`Remove ${series.name}`}
                  variant="ghost"
                  onClick={() => onRemoveSeries(series.id)}
                >
                  <Trash2 className="h-4 w-4 text-crimson-text" aria-hidden="true" />
                </IconButton>
              </div>

              <div className="space-y-2">
                {selectedStats.map((stat) => (
                  <SyncedStatInput
                    key={stat.id}
                    name={stat.name}
                    value={series.values[stat.id] ?? scaleMin}
                    min={scaleMin}
                    max={scaleMax}
                    onChange={(next) => onUpdateSeriesValue(series.id, stat.id, next)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
