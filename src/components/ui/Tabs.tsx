import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn.ts';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: ReactNode | undefined;
}

export interface TabsProps<T extends string = string> {
  label: string;
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean | undefined;
}

export function Tabs<T extends string>({
  label,
  items,
  value,
  onChange,
  compact = false,
}: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLButtonElement>) {
    if (items.length === 0) return;
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = items.length - 1;

    if (nextIndex >= 0) {
      event.preventDefault();
      const target = items[nextIndex];
      if (target) {
        onChange(target.id);
        refs.current[nextIndex]?.focus();
      }
    }
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap gap-1.5 border-b-2 border-ink bg-ink/50 p-1"
    >
      {items.map((item, index) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            className={cn(
              'clip-corners clip-corners-sm inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 border-2 font-semibold uppercase transition-colors duration-150',
              compact
                ? 'px-2.5 py-1.5 text-xs tracking-wider'
                : 'px-3.5 py-2 text-xs tracking-[0.14em]',
              active
                ? 'border-gold bg-crimson-deep text-bone'
                : 'border-transparent bg-charcoal text-ash hover:border-ash/40 hover:text-bone',
            )}
          >
            {item.icon ? <span aria-hidden="true">{item.icon}</span> : null}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
