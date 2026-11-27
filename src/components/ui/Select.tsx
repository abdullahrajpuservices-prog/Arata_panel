import { useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn.ts';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean | undefined;
}

export interface SelectProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'children' | 'onChange'
> {
  label: string;
  options: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
  hideLabel?: boolean | undefined;
}

export function Select({
  label,
  options,
  value,
  onChange,
  hideLabel = false,
  id: providedId,
  className,
  ...rest
}: SelectProps) {
  const generatedId = useId();
  const selectId = providedId ?? generatedId;

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label
        htmlFor={selectId}
        className={cn(
          'text-xs font-semibold tracking-[0.14em] text-ash uppercase',
          hideLabel && 'visually-hidden',
        )}
      >
        {label}
      </label>
      <div className="clip-corners clip-corners-sm relative flex min-h-[44px] items-center border-2 border-ash/35 bg-slate hover:border-ash/70 focus-within:border-gold">
        <select
          id={selectId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-[44px] w-full cursor-pointer appearance-none bg-transparent pr-9 pl-3 text-sm font-semibold text-bone focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
          {...rest}
        >
          {options.map((option) => (
            <option
              key={option.value}
              value={option.value}
              disabled={option.disabled}
              className="bg-charcoal text-bone"
            >
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 h-4 w-4 text-ash"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
