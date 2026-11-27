import { useId } from 'react';
import { clampValue, normalizeValue } from '@/lib/scale/index.ts';
import { cn } from '@/lib/cn.ts';

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number | undefined;
  onChange: (value: number) => void;
  disabled?: boolean | undefined;
  hideLabel?: boolean | undefined;
  id?: string | undefined;
  className?: string | undefined;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  disabled = false,
  hideLabel = false,
  id: providedId,
  className,
}: SliderProps) {
  const generatedId = useId();
  const sliderId = providedId ?? generatedId;
  const pct = Math.round(normalizeValue(value, min, max) * 100);

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label
        htmlFor={sliderId}
        className={cn(
          'text-xs font-semibold tracking-[0.14em] text-ash uppercase',
          hideLabel && 'visually-hidden',
        )}
      >
        {label}
      </label>
      <div className="flex min-h-[44px] items-center">
        <input
          id={sliderId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={clampValue(value, min, max)}
          disabled={disabled}
          onChange={(event) => onChange(clampValue(Number(event.target.value), min, max))}
          style={{
            background: `linear-gradient(to right, var(--crimson) 0%, var(--crimson) ${pct}%, var(--slate) ${pct}%, var(--slate) 100%)`,
          }}
          className="h-2.5 w-full cursor-pointer appearance-none border border-ink accent-gold disabled:cursor-not-allowed disabled:opacity-45 [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-gold [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-gold"
        />
      </div>
    </div>
  );
}
