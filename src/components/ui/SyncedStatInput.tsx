import { Award } from 'lucide-react';
import { stepForScale } from '@/lib/scale/index.ts';
import { NumberField } from './NumberField.tsx';
import { Slider } from './Slider.tsx';

export interface SyncedStatInputProps {
  name: string;
  description?: string | undefined;
  value: number;
  min: number;
  max: number;
  isTopStat?: boolean | undefined;
  disabled?: boolean | undefined;
  onChange: (value: number) => void;
}

export function SyncedStatInput({
  name,
  description,
  value,
  min,
  max,
  isTopStat = false,
  disabled = false,
  onChange,
}: SyncedStatInputProps) {
  const step = stepForScale(min, max);

  return (
    <div className="clip-corners clip-corners-sm border-2 border-ink bg-charcoal px-3 py-2.5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold tracking-wide text-bone uppercase">
              {name}
            </span>
            {isTopStat ? (
              <span
                className="inline-flex items-center gap-1 bg-gold px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-ink uppercase"
                title="Top stat"
              >
                <Award className="h-3 w-3" aria-hidden="true" />
                <span>Top</span>
              </span>
            ) : null}
          </div>
          {description ? (
            <p className="m-0 truncate text-[11px] text-ash/80">{description}</p>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_5.5rem] items-center gap-3">
        <Slider
          label={`${name} slider`}
          hideLabel
          value={value}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={onChange}
        />
        <NumberField
          label={`${name} value`}
          hideLabel
          value={value}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
    </div>
  );
}
