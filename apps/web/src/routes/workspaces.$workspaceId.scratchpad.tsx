import { createFileRoute, Link } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { AppShell } from '../components/layout/AppShell';
import { ExcalidrawWrapper } from '../features/scratchpad';
import { ChevronRight, ArrowLeft } from 'lucide-react';

export const Route = createFileRoute('/workspaces/$workspaceId/scratchpad')({
  component: WorkspaceScratchpadRoute,
});

function WorkspaceScratchpadRoute() {
  const { workspaceId } = Route.useParams();

  const { data: workspace } = useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: () => api.workspaces.get(workspaceId),
  });

  return (
    <AppShell currentWorkspaceId={workspaceId}>
      <div className="flex h-full w-full flex-col overflow-hidden bg-transparent">
        {/* Breadcrumb Navigation Bar */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 bg-[var(--scrim)] backdrop-blur-[9px] select-none">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] min-w-0">
            <Link
              to="/workspaces/$workspaceId"
              params={{ workspaceId }}
              className="flex items-center gap-1.5 font-medium text-[var(--text-primary)] hover:text-[var(--primary)] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{workspace?.name || 'Workspace'}</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span className="font-semibold text-[var(--text-primary)]">Whiteboard</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">
              Infinite Drawing Surface • Auto-Saved
            </span>
          </div>
        </header>

        {/* Fullscreen Excalidraw Canvas */}
        <div className="flex-1 w-full h-full relative">
          <ExcalidrawWrapper key={workspaceId} workspaceId={workspaceId} />
        </div>
      </div>
    </AppShell>
  );
}
