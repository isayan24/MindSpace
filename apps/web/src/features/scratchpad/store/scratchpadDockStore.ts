import { useState, useEffect } from 'react';
import { readStorageWithLegacy } from '../../../lib/storage';

const DOCK_WIDTH_KEY = 'mindspace:scratchpad-width';
const LEGACY_DOCK_WIDTH_KEY = 'secondbrain:scratchpad-width';
const DOCK_OPEN_KEY = 'mindspace:scratchpad-open';
const LEGACY_DOCK_OPEN_KEY = 'secondbrain:scratchpad-open';

export const MIN_DOCK_WIDTH = 360;
export const MAX_DOCK_WIDTH = 1400;
export const MIN_RESOURCE_WIDTH = 380;
export const DEFAULT_DOCK_WIDTH = 580;

export interface ScratchpadDockState {
  isOpen: boolean;
  dockWidth: number;
  isExpanded: boolean;
}

const listeners = new Set<() => void>();

let currentState: ScratchpadDockState = {
  isOpen: false,
  dockWidth: DEFAULT_DOCK_WIDTH,
  isExpanded: false,
};

// Initialize from localStorage if available
if (typeof localStorage !== 'undefined') {
  try {
    const savedWidth = readStorageWithLegacy(DOCK_WIDTH_KEY, LEGACY_DOCK_WIDTH_KEY);
    if (savedWidth) {
      const parsed = parseInt(savedWidth, 10);
      if (!isNaN(parsed) && parsed >= MIN_DOCK_WIDTH && parsed <= MAX_DOCK_WIDTH) {
        currentState.dockWidth = parsed;
      }
    }

    const savedOpen = readStorageWithLegacy(DOCK_OPEN_KEY, LEGACY_DOCK_OPEN_KEY);
    if (savedOpen === 'true') {
      currentState.isOpen = true;
    }
  } catch {}
}

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export const scratchpadDockStore = {
  getState(): ScratchpadDockState {
    return currentState;
  },

  setOpen(isOpen: boolean) {
    currentState = {
      ...currentState,
      isOpen,
      ...(isOpen ? {} : { isExpanded: false }),
    };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(DOCK_OPEN_KEY, isOpen ? 'true' : 'false');
      } catch {}
    }
    notify();
  },

  open() {
    this.setOpen(true);
  },

  close() {
    this.setOpen(false);
  },

  toggle() {
    this.setOpen(!currentState.isOpen);
  },

  setExpanded(isExpanded: boolean) {
    currentState = {
      ...currentState,
      isExpanded,
      ...(isExpanded ? { isOpen: true } : {}),
    };
    notify();
  },

  toggleExpanded() {
    this.setExpanded(!currentState.isExpanded);
  },

  setWidth(dockWidth: number, maxAvailableWidth?: number) {
    const maxBound = maxAvailableWidth
      ? Math.max(MIN_DOCK_WIDTH, maxAvailableWidth - MIN_RESOURCE_WIDTH)
      : MAX_DOCK_WIDTH;
    const clamped = Math.max(MIN_DOCK_WIDTH, Math.min(maxBound, dockWidth));
    currentState = { ...currentState, dockWidth: clamped };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(DOCK_WIDTH_KEY, clamped.toString());
      } catch {}
    }
    notify();
  },

  resetToBalanced(availableWidth?: number) {
    const total = availableWidth || (typeof window !== 'undefined' ? window.innerWidth : 1200);
    const half = Math.round(total / 2);
    this.setWidth(half, total);
  },

  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useScratchpadDock() {
  const [state, setState] = useState<ScratchpadDockState>(() => scratchpadDockStore.getState());

  useEffect(() => {
    return scratchpadDockStore.subscribe(() => {
      setState(scratchpadDockStore.getState());
    });
  }, []);

  return {
    isOpen: state.isOpen,
    dockWidth: state.dockWidth,
    isExpanded: state.isExpanded,
    open: () => scratchpadDockStore.open(),
    close: () => scratchpadDockStore.close(),
    toggle: () => scratchpadDockStore.toggle(),
    setExpanded: (expanded: boolean) => scratchpadDockStore.setExpanded(expanded),
    toggleExpanded: () => scratchpadDockStore.toggleExpanded(),
    setWidth: (width: number, maxAvailableWidth?: number) =>
      scratchpadDockStore.setWidth(width, maxAvailableWidth),
    resetToBalanced: (availableWidth?: number) =>
      scratchpadDockStore.resetToBalanced(availableWidth),
  };
}
