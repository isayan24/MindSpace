import { Suspense, lazy } from 'react';
import { ScratchpadLoadingSkeleton } from './ScratchpadLoadingSkeleton';
import { useScratchpad } from '../hooks/useScratchpad';

export interface ExcalidrawWrapperProps {
  workspaceId: string;
  isSplitView?: boolean;
  onClose?: () => void;
  onToggleExpand?: () => void;
  isExpanded?: boolean;
}

const ExcalidrawLazy = lazy(() => import('./ExcalidrawLazy'));

export function ExcalidrawWrapper(props: ExcalidrawWrapperProps) {
  const scratchpadHook = useScratchpad(props.workspaceId);

  // SSR Guard: Excalidraw relies on canvas and browser APIs; render skeleton on server
  if (typeof window === 'undefined') {
    return <ScratchpadLoadingSkeleton />;
  }

  // Strictly gate mounting until initial scratchpad data has finished loading from the database
  if (scratchpadHook.isLoading) {
    return <ScratchpadLoadingSkeleton />;
  }

  // Never mount an empty canvas when the remote load failed (prevents overwriting cloud data)
  if (scratchpadHook.error) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm font-medium text-[var(--text-primary)]">
          Couldn&apos;t load whiteboard
        </p>
        <p className="max-w-sm text-xs text-[var(--text-muted)]">
          Check your connection and retry so your existing canvas isn&apos;t overwritten.
        </p>
        <button
          type="button"
          onClick={() => {
            void scratchpadHook.refetch();
          }}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <Suspense fallback={<ScratchpadLoadingSkeleton />}>
      <ExcalidrawLazy
        key={props.workspaceId}
        {...props}
        initialScratchpad={scratchpadHook.scratchpad ?? null}
        scratchpadHook={scratchpadHook}
      />
    </Suspense>
  );
}
