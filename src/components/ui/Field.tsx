import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  trailingSlot?: ReactNode | undefined;
  id?: string | undefined;
}

export function Field({
  label,
  hint,
  error,
  trailingSlot,
  id: providedId,
  className,
  required,
  ...inputProps
}: FieldProps) {
  const generatedId = useId();
  const inputId = providedId ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="flex items-center justify-between text-xs font-semibold tracking-[0.14em] text-ash uppercase"
      >
        <span>{label}</span>
        {required ? (
          <span className="text-[11px] tracking-widest text-crimson-text">Required</span>
        ) : null}
      </label>

      <div
        className={cn(
          'clip-corners clip-corners-sm flex min-h-[48px] items-center border-2 bg-slate transition-colors duration-150 focus-within:border-gold',
          error ? 'border-crimson-text' : 'border-ash/35 hover:border-ash/70',
        )}
      >
        <input
          id={inputId}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={cn(
            'min-h-[44px] w-full bg-transparent px-3.5 py-2 text-base text-bone placeholder:text-ash/50 focus:outline-none',
            className,
          )}
          {...inputProps}
        />
        {trailingSlot ? <div className="shrink-0 pr-1.5">{trailingSlot}</div> : null}
      </div>

      {hint ? (
        <p id={hintId} className="m-0 text-xs text-ash/85">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="m-0 text-xs font-semibold text-crimson-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
