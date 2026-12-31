import { create } from 'zustand';
import type { Tone } from './badge';

export type ToastItem = {
  id: number;
  title: string;
  description?: string;
  tone?: Tone;
  action?: { label: string; onSelect: () => void };
  /** 省略時は5秒。Infinity で自動では閉じない。 */
  duration?: number;
};

type ToastState = {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => number;
  dismiss: (id: number) => void;
};

let nextId = 0;

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (toast) => {
    const id = ++nextId;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    return id;
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export const toast = (item: Omit<ToastItem, 'id'>) => useToastStore.getState().push(item);
