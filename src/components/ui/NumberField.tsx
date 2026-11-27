import { useId, useState, type KeyboardEvent } from 'react';
import { clampValue } from '@/lib/scale/index.ts';
import { cn } from '@/lib/cn.ts';

export interface NumberFieldProps {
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

export function NumberField({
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
}: NumberFieldProps) {
  const generatedId = useId();
  const inputId = providedId ?? generatedId;
  const [editingText, setEditingText] = useState<string | null>(null);

  const displayValue = editingText ?? String(value);

  function commitValue(rawText: string) {
    const parsed = Number(rawText);
    const next =
      rawText.trim() !== '' && Number.isFinite(parsed) ? clampValue(parsed, min, max) : value;
    setEditingText(null);
    if (next !== value) onChange(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = clampValue(value + step, min, max);
      setEditingText(String(next));
      onChange(next);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = clampValue(value - step, min, max);
      setEditingText(String(next));
      onChange(next);
    } else if (event.key === 'Enter') {
      commitValue(displayValue);
    }
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label
        htmlFor={inputId}
        className={cn(
          'text-xs font-semibold tracking-[0.14em] text-ash uppercase',
          hideLabel && 'visually-hidden',
        )}
      >
        {label}
      </label>
      <input
        id={inputId}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={displayValue}
        onFocus={() => setEditingText(String(value))}
        onChange={(event) => {
          const raw = event.target.value;
          setEditingText(raw);
          const numeric = Number(raw);
          if (raw.trim() !== '' && Number.isFinite(numeric)) {
            onChange(clampValue(numeric, min, max));
          }
        }}
        onBlur={() => commitValue(displayValue)}
        onKeyDown={handleKeyDown}
        className="tabular clip-corners clip-corners-sm min-h-[44px] w-full border-2 border-ash/35 bg-slate px-2.5 py-1.5 text-right text-sm text-bone hover:border-ash/70 focus:border-gold focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
      />
    </div>
  );
}
