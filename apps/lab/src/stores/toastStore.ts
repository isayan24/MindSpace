import { useSyncExternalStore } from 'react';

export type AdminToastType = 'success' | 'error' | 'info';

export interface AdminToast {
  id: string;
  type: AdminToastType;
  title: string;
  description?: string;
}

type Listener = () => void;

class AdminToastStore {
  private items: AdminToast[] = [];
  private listeners = new Set<Listener>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.items;

  private notify() {
    this.items = [...this.items];
    this.listeners.forEach((listener) => listener());
  }

  push(type: AdminToastType, title: string, description?: string, durationMs = 4000) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    this.items = [...this.items.slice(-3), { id, type, title, description }];
    this.notify();

    const timer = setTimeout(() => this.dismiss(id), durationMs);
    this.timers.set(id, timer);
    return id;
  }

  dismiss(id: string) {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.items = this.items.filter((t) => t.id !== id);
    this.notify();
  }
}

export const toastStore = new AdminToastStore();

export const adminToast = {
  success: (title: string, description?: string) => toastStore.push('success', title, description),
  error: (title: string, description?: string) => toastStore.push('error', title, description, 6000),
  info: (title: string, description?: string) => toastStore.push('info', title, description),
};

export function useToasts(): AdminToast[] {
  return useSyncExternalStore(toastStore.subscribe, toastStore.getSnapshot, () => []);
}
