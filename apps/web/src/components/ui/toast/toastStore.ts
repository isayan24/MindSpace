import { useSyncExternalStore } from 'react';

export type ToastType = 'error' | 'success' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  durationMs?: number;
  createdAt: number;
}

type Listener = () => void;

class ToastStore {
  private toasts: ToastItem[] = [];
  private listeners = new Set<Listener>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): ToastItem[] => {
    return this.toasts;
  };

  private notify() {
    this.toasts = [...this.toasts];
    this.listeners.forEach((l) => l());
  }

  public addToast = (toast: Omit<ToastItem, 'id' | 'createdAt'> & { id?: string }): string => {
    const id = toast.id || `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const durationMs = toast.durationMs ?? (toast.type === 'error' ? 6000 : 4000);

    if (this.timers.has(id)) {
      clearTimeout(this.timers.get(id));
      this.timers.delete(id);
    }

    const item: ToastItem = {
      ...toast,
      id,
      durationMs,
      createdAt: Date.now(),
    };

    // Keep up to 5 concurrent toasts
    if (this.toasts.length >= 5) {
      const oldest = this.toasts[0];
      this.removeToast(oldest.id);
    }

    this.toasts.push(item);
    this.notify();

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.removeToast(id);
      }, durationMs);
      this.timers.set(id, timer);
    }

    return id;
  };

  public removeToast = (id: string) => {
    if (this.timers.has(id)) {
      clearTimeout(this.timers.get(id));
      this.timers.delete(id);
    }
    this.toasts = this.toasts.filter((t) => t.id !== id);
    this.notify();
  };

  public clear = () => {
    this.timers.forEach((t) => clearTimeout(t));
    this.timers.clear();
    this.toasts = [];
    this.notify();
  };
}

export const toastStore = new ToastStore();

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(
    toastStore.subscribe,
    toastStore.getSnapshot,
    toastStore.getSnapshot
  );
}
