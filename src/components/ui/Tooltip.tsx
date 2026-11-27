import { useId, useState, type ReactNode } from 'react';

export interface TooltipProps {
  content: string;
  children: ReactNode;
}

export function Tooltip({ content, children }: TooltipProps) {
  const tooltipId = useId();
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span aria-describedby={open ? tooltipId : undefined} className="inline-flex">
        {children}
      </span>
      {open ? (
        <span
          id={tooltipId}
          role="tooltip"
          className="clip-corners clip-corners-sm pointer-events-none absolute bottom-full left-1/2 z-60 mb-2 w-max max-w-56 -translate-x-1/2 border-2 border-gold bg-ink px-2.5 py-1.5 text-center text-[11px] font-semibold leading-snug text-bone shadow-[3px_3px_0_#E3151A]"
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
