import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { api, type NodeItem, type ResourceItem } from '../lib/api';
import { AppShell } from '../components/layout/AppShell';
import { CascadingSidebarSkeleton, type AncestorItem } from '../features/navigation';
import { ExplorerView, BreadcrumbDropLink } from '../features/explorer';
import { Folder, ChevronRight, ArrowLeft } from 'lucide-react';

type WorkspaceSearch = {
  preview?: string;
};

export const Route = createFileRoute('/workspaces/$workspaceId/')({
  validateSearch: (search: Record<string, unknown>): WorkspaceSearch => ({
    preview: typeof search.preview === 'string' ? search.preview : undefined,
  }),
  component: WorkspacePage,
});

const EMPTY_NODES: NodeItem[] = Object.freeze([]) as unknown as NodeItem[];
const EMPTY_RESOURCES: ResourceItem[] = Object.freeze([]) as unknown as ResourceItem[];

function WorkspacePage() {
  const { workspaceId } = Route.useParams();
  const searchParams = Route.useSearch();
  const navigate = useNavigate();

  const {
    data: workspace,
    isLoading: isLoadingWorkspace,
    isError: isWorkspaceError,
  } = useQuery({
    queryKey: ['workspace', workspaceId],
    queryFn: () => api.workspaces.get(workspaceId),
  });

  const { data: nodes = EMPTY_NODES } = useQuery({
    queryKey: ['nodes', workspaceId],
    queryFn: () => api.nodes.list(workspaceId),
    enabled: !!workspace,
  });

  const { data: resources = EMPTY_RESOURCES } = useQuery({
    queryKey: ['resources', workspaceId, null],
    queryFn: () => api.resources.list({ workspaceId, parentNodeId: null }),
    enabled: !!workspace,
  });

  if (isLoadingWorkspace) {
    return (
      <AppShell
        currentWorkspaceId={workspaceId}
        customSidebar={<CascadingSidebarSkeleton ancestorCount={1} />}
      >
        <div className="flex h-full w-full flex-col overflow-hidden">
          <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-6 bg-[var(--scrim)] backdrop-blur-[9px]">
            <div className="h-4 w-32 animate-pulse rounded bg-[var(--surface-subtle)]" />
            <div className="flex gap-2">
              <div className="h-8 w-20 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
            </div>
          </header>
          <div className="flex-1 overflow-y-auto p-8 space-y-6">
            <div className="h-8 w-48 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]"
                />
              ))}
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  if (isWorkspaceError || !workspace) {
    return (
      <AppShell currentWorkspaceId={workspaceId}>
        <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 text-red-500 mb-4">
            <Folder className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Workspace not found
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm">
            This workspace may have been deleted or you do not have permission to view it.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to My Saves</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  const ancestorItems: AncestorItem[] = [
    {
      id: 'all_workspaces',
      name: 'Workspaces',
      type: 'workspace',
      onClick: () => navigate({ to: '/' }),
    },
  ];

  const breadcrumbs = (
    <>
      <BreadcrumbDropLink
        to="/"
        target={{ workspaceId: null, parentNodeId: null }}
        destinationName="My Saves"
        className="hover:text-[var(--text-primary)] transition-colors font-medium"
      >
        My Saves
      </BreadcrumbDropLink>
      <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
      <span className="font-semibold text-[var(--text-primary)] truncate max-w-[200px] sm:max-w-xs">
        {workspace.name}
      </span>
    </>
  );

  return (
    <ExplorerView
      workspaceId={workspaceId}
      ancestors={ancestorItems}
      title={workspace.name}
      subtitle={`${nodes.length} ${nodes.length === 1 ? 'folder' : 'folders'} · ${resources.length} ${resources.length === 1 ? 'resource' : 'resources'}`}
      folders={nodes}
      resources={resources}
      currentWorkspace={workspace}
      createdAt={workspace.createdAt}
      updatedAt={workspace.updatedAt}
      previewResourceId={searchParams.preview}
      onPreviewResourceChange={(resId) => {
        navigate({
          to: '/workspaces/$workspaceId',
          params: { workspaceId },
          search: (prev: WorkspaceSearch) => {
            const next = { ...prev };
            if (resId) {
              next.preview = resId;
            } else {
              delete next.preview;
            }
            return next;
          },
        });
      }}
      onOpenFolder={(folder) =>
        navigate({
          to: '/workspaces/$workspaceId/nodes/$nodeId',
          params: { workspaceId, nodeId: folder.id },
        })
      }
      breadcrumbs={breadcrumbs}
    />
  );
}
