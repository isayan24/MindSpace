import { createContext, useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface ViewerSlotContextValue {
  centerSlot: HTMLElement | null;
}

export const ViewerSlotContext = createContext<ViewerSlotContextValue>({
  centerSlot: null,
});

export function useViewerCenterSlot() {
  return useContext(ViewerSlotContext).centerSlot;
}

export function ViewerCenterPortal({ children }: { children: ReactNode }) {
  const centerSlot = useViewerCenterSlot();
  if (!centerSlot) return null;
  return createPortal(children, centerSlot);
}
