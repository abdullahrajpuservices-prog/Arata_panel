import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './IconButton.tsx';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function Dialog({ open, onClose, title, children }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialogRef.current;
    if (!element) return;
    if (open && !element.open) {
      element.showModal();
    } else if (!open && element.open) {
      element.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="clip-corners m-auto w-[min(92vw,32rem)] border-2 border-crimson bg-charcoal p-0 text-bone backdrop:bg-ink/85"
    >
      {open ? (
        <>
          <div className="flex items-center justify-between border-b-2 border-ink bg-slate px-5 py-3">
            <h2 className="text-2xl tracking-wide text-bone">{title}</h2>
            <IconButton label="Close dialog" variant="ghost" onClick={onClose}>
              <X className="h-5 w-5" aria-hidden="true" />
            </IconButton>
          </div>
          <div className="p-5">{children}</div>
        </>
      ) : null}
    </dialog>
  );
}
