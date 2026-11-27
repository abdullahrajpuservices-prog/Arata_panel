import { create } from 'zustand';

export type ToastTone = 'info' | 'success' | 'danger';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

interface ToastState {
  items: ToastItem[];
  push: (message: string, tone?: ToastTone) => string;
  dismiss: (id: string) => void;
}

const DEFAULT_TOAST_TTL_MS = 4500;

export const useToastStore = create<ToastState>((set) => ({
  items: [],
  push(message, tone = 'info') {
    const id = crypto.randomUUID();
    set((state) => ({ items: [...state.items, { id, message, tone }] }));
    setTimeout(() => {
      set((state) => ({ items: state.items.filter((item) => item.id !== id) }));
    }, DEFAULT_TOAST_TTL_MS);
    return id;
  },
  dismiss(id) {
    set((state) => ({ items: state.items.filter((item) => item.id !== id) }));
  },
}));
