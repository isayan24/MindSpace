export interface CascadingSidebarSkeletonProps {
  ancestorCount?: number;
}

export function CascadingSidebarSkeleton({ ancestorCount = 1 }: CascadingSidebarSkeletonProps) {
  return (
    <div className="flex h-full shrink-0 select-none overflow-hidden">
      {/* 1. Ancestor Spine Skeletons */}
      {Array.from({ length: ancestorCount }).map((_, idx) => (
        <div
          key={idx}
          className="ds-sidebar-rail flex h-full w-9 shrink-0 flex-col items-center justify-between border-r border-[var(--border)] bg-[var(--surface-subtle)] py-4"
        >
          <div className="flex flex-col items-center gap-3">
            <div className="h-6 w-6 rounded-md bg-[var(--border)] animate-pulse" />
            <div className="h-16 w-2.5 rounded bg-[var(--border)]/70 animate-pulse" />
          </div>
          <div className="h-3 w-3 rounded-full bg-[var(--border)]/50 animate-pulse" />
        </div>
      ))}

      {/* 2. Active Panel Skeleton */}
      <div className="ds-sidebar flex h-full w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
        {/* Header Skeleton */}
        <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="h-7 w-7 rounded-md bg-[var(--surface-subtle)] animate-pulse shrink-0" />
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-24 rounded bg-[var(--surface-subtle)] animate-pulse" />
              <div className="h-2.5 w-16 rounded bg-[var(--surface-subtle)] animate-pulse" />
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <div className="h-6 w-6 rounded-md bg-[var(--surface-subtle)] animate-pulse" />
            <div className="h-6 w-6 rounded-md bg-[var(--surface-subtle)] animate-pulse" />
          </div>
        </div>

        {/* List Skeleton */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-5">
          {/* Folders Section Skeleton */}
          <div className="space-y-1.5">
            <div className="h-2.5 w-16 rounded bg-[var(--surface-subtle)] animate-pulse mx-2 mb-2" />
            <div className="h-8 rounded-lg bg-[var(--surface-subtle)]/50 animate-pulse flex items-center px-2 gap-2">
              <div className="h-4 w-4 rounded bg-[var(--border)] shrink-0" />
              <div className="h-3 w-28 rounded bg-[var(--border)]" />
            </div>
            <div className="h-8 rounded-lg bg-[var(--surface-subtle)]/50 animate-pulse flex items-center px-2 gap-2">
              <div className="h-4 w-4 rounded bg-[var(--border)] shrink-0" />
              <div className="h-3 w-20 rounded bg-[var(--border)]" />
            </div>
          </div>

          {/* Resources Section Skeleton */}
          <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
            <div className="h-2.5 w-20 rounded bg-[var(--surface-subtle)] animate-pulse mx-2 mb-2" />
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-8 rounded-lg bg-[var(--surface-subtle)]/50 animate-pulse flex items-center px-2 gap-2"
              >
                <div className="h-4 w-4 rounded bg-[var(--border)] shrink-0" />
                <div className="h-3 w-36 rounded bg-[var(--border)]" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
