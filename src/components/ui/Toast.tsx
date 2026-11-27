import { X } from 'lucide-react';
import { cn } from '@/lib/cn.ts';
import { IconButton } from './IconButton.tsx';
import { useToastStore, type ToastTone } from './toast-store.ts';

const TONE_CLASSES: Readonly<Record<ToastTone, string>> = {
  info: 'border-ash bg-charcoal text-bone',
  success: 'border-gold bg-charcoal text-bone',
  danger: 'border-crimson bg-crimson-deep text-bone',
};

export function ToastViewport() {
  const items = useToastStore((state) => state.items);
  const dismiss = useToastStore((state) => state.dismiss);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed right-4 bottom-24 z-60 flex w-[min(90vw,22rem)] flex-col gap-2 md:bottom-10"
    >
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className={cn(
            'clip-corners clip-corners-sm flex items-center justify-between gap-3 border-2 px-4 py-2.5 text-sm shadow-[4px_4px_0_#0A0A0D]',
            TONE_CLASSES[item.tone],
          )}
        >
          <span>{item.message}</span>
          <IconButton label="Dismiss notification" variant="ghost" onClick={() => dismiss(item.id)}>
            <X className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
