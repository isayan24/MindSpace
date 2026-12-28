import { useSyncExternalStore } from 'react';

type Listener = () => void;

class StepUpStore {
  private open = false;
  private resolver: ((verified: boolean) => void) | null = null;
  private listeners = new Set<Listener>();

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.open;

  private notify() {
    this.listeners.forEach((l) => l());
  }

  requestVerification(): Promise<boolean> {
    if (this.open && this.resolver) {
      return new Promise<boolean>((resolve) => {
        const prev = this.resolver;
        this.resolver = (ok) => {
          prev?.(ok);
          resolve(ok);
        };
      });
    }
    this.open = true;
    this.notify();
    return new Promise<boolean>((resolve) => {
      this.resolver = resolve;
    });
  }

  complete(verified: boolean) {
    this.open = false;
    const resolve = this.resolver;
    this.resolver = null;
    this.notify();
    resolve?.(verified);
  }
}

export const stepUpStore = new StepUpStore();

export function useStepUpOpen(): boolean {
  return useSyncExternalStore(stepUpStore.subscribe, stepUpStore.getSnapshot, () => false);
}
