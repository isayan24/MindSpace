import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { toastStore } from './toastStore';

describe('toastStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    toastStore.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts with an empty toast list', () => {
    expect(toastStore.getSnapshot()).toEqual([]);
  });

  it('adds a toast and notifies listeners', () => {
    const listener = vi.fn();
    const unsubscribe = toastStore.subscribe(listener);

    const id = toastStore.addToast({
      type: 'info',
      title: 'Test Toast',
      message: 'Hello world',
    });

    expect(typeof id).toBe('string');
    expect(listener).toHaveBeenCalledTimes(1);

    const snapshot = toastStore.getSnapshot();
    expect(snapshot.length).toBe(1);
    expect(snapshot[0].id).toBe(id);
    expect(snapshot[0].title).toBe('Test Toast');
    expect(snapshot[0].message).toBe('Hello world');
    expect(snapshot[0].type).toBe('info');

    unsubscribe();
  });

  it('removes a toast by ID', () => {
    const id1 = toastStore.addToast({ type: 'success', title: 'Toast 1' });
    const id2 = toastStore.addToast({ type: 'info', title: 'Toast 2' });

    expect(toastStore.getSnapshot().length).toBe(2);

    toastStore.removeToast(id1);

    const snapshot = toastStore.getSnapshot();
    expect(snapshot.length).toBe(1);
    expect(snapshot[0].id).toBe(id2);
  });

  it('auto-dismisses toast after specified duration', () => {
    toastStore.addToast({
      type: 'info',
      title: 'Auto dismiss',
      durationMs: 3000,
    });

    expect(toastStore.getSnapshot().length).toBe(1);

    // Advance 2.9 seconds - should still be there
    vi.advanceTimersByTime(2900);
    expect(toastStore.getSnapshot().length).toBe(1);

    // Advance past 3 seconds - should be dismissed
    vi.advanceTimersByTime(200);
    expect(toastStore.getSnapshot().length).toBe(0);
  });

  it('limits to 5 concurrent toasts by dropping the oldest', () => {
    for (let i = 1; i <= 6; i++) {
      toastStore.addToast({
        id: `toast-${i}`,
        type: 'info',
        title: `Toast ${i}`,
        durationMs: 100000,
      });
    }

    const snapshot = toastStore.getSnapshot();
    expect(snapshot.length).toBe(5);
    // Oldest (toast-1) should have been dropped
    expect(snapshot.map((t) => t.id)).toEqual([
      'toast-2',
      'toast-3',
      'toast-4',
      'toast-5',
      'toast-6',
    ]);
  });

  it('clears all toasts and timers', () => {
    toastStore.addToast({ type: 'error', title: 'Toast 1' });
    toastStore.addToast({ type: 'error', title: 'Toast 2' });
    expect(toastStore.getSnapshot().length).toBe(2);

    toastStore.clear();
    expect(toastStore.getSnapshot().length).toBe(0);
  });
});
