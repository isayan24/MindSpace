import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { api, type ResourceItem } from '../lib/api';
import { AppShell } from '../components/layout/AppShell';
import { CascadingSidebarSkeleton, type AncestorItem } from '../features/navigation';
import { ExplorerView, BreadcrumbDropLink } from '../features/explorer';
import { Folder, ChevronRight, ArrowLeft } from 'lucide-react';

type ContainerSearch = {
  preview?: string;
};

export const Route = createFileRoute('/workspaces/$workspaceId/nodes/$nodeId')({
  validateSearch: (search: Record<string, unknown>): ContainerSearch => ({
    preview: typeof search.preview === 'string' ? search.preview : undefined,
  }),
  component: ContainerPage,
});

const EMPTY_RESOURCES: ResourceItem[] = Object.freeze([]) as unknown as ResourceItem[];

function ContainerPage() {
  const { workspaceId, nodeId } = Route.useParams();
  const searchParams = Route.useSearch();
  const navigate = useNavigate();

  const {
    data: node,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['node', nodeId],
    queryFn: () => api.nodes.get(nodeId),
  });

  const { data: resources = EMPTY_RESOURCES } = useQuery({
    queryKey: ['resources', workspaceId, nodeId],
    queryFn: () => api.resources.list({ workspaceId, parentNodeId: nodeId }),
    enabled: !!node,
  });

  if (isLoading) {
    return (
      <AppShell
        currentWorkspaceId={workspaceId}
        customSidebar={<CascadingSidebarSkeleton ancestorCount={2} />}
      >
        <div className="flex h-full w-full flex-col overflow-hidden">
          <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-6 bg-[var(--scrim)] backdrop-blur-[9px]">
            <div className="h-4 w-40 animate-pulse rounded bg-[var(--surface-subtle)]" />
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

  if (isError || !node) {
    return (
      <AppShell currentWorkspaceId={workspaceId}>
        <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10 text-red-500 mb-4">
            <Folder className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Container not found
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)] max-w-sm">
            {error instanceof Error
              ? error.message
              : 'This container does not exist or has been deleted.'}
          </p>
          <Link
            to="/workspaces/$workspaceId"
            params={{ workspaceId }}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to Workspace</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  const childNodes = node.children || [];
  const ancestors = node.ancestors || [];

  const ancestorItems: AncestorItem[] = [
    {
      id: workspaceId,
      name: node.workspace?.name || 'Workspace',
      type: 'workspace',
      onClick: () =>
        navigate({
          to: '/workspaces/$workspaceId',
          params: { workspaceId },
        }),
    },
    ...ancestors.map((anc) => ({
      id: anc.id,
      name: anc.name,
      type: 'container' as const,
      onClick: () =>
        navigate({
          to: '/workspaces/$workspaceId/nodes/$nodeId',
          params: { workspaceId, nodeId: anc.id },
        }),
    })),
  ];

  const breadcrumbs = (
    <>
      <BreadcrumbDropLink
        to="/"
        target={{ workspaceId: null, parentNodeId: null }}
        destinationName="My Saves"
        className="hover:text-[var(--text-primary)] transition-colors font-medium shrink-0"
      >
        My Saves
      </BreadcrumbDropLink>
      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />

      <BreadcrumbDropLink
        to="/workspaces/$workspaceId"
        params={{ workspaceId }}
        target={{ workspaceId, parentNodeId: null }}
        destinationName={node.workspace?.name || 'Workspace Root'}
        className="hover:text-[var(--text-primary)] transition-colors font-medium truncate max-w-[120px]"
      >
        {node.workspace?.name || 'Workspace'}
      </BreadcrumbDropLink>

      {ancestors.map((ancestor) => (
        <div key={ancestor.id} className="flex items-center gap-1.5 shrink-0">
          <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <BreadcrumbDropLink
            to="/workspaces/$workspaceId/nodes/$nodeId"
            params={{ workspaceId, nodeId: ancestor.id }}
            target={{ workspaceId, parentNodeId: ancestor.id }}
            destinationName={ancestor.name}
            className="hover:text-[var(--text-primary)] transition-colors font-medium truncate max-w-[120px]"
          >
            {ancestor.name}
          </BreadcrumbDropLink>
        </div>
      ))}

      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
      <span className="font-semibold text-[var(--text-primary)] truncate max-w-[140px] sm:max-w-xs">
        {node.name}
      </span>
    </>
  );

  return (
    <ExplorerView
      workspaceId={workspaceId}
      currentFolderId={nodeId}
      currentFolderName={node.name}
      ancestors={ancestorItems}
      title={node.name}
      subtitle={`${childNodes.length} ${childNodes.length === 1 ? 'folder' : 'folders'} · ${resources.length} ${resources.length === 1 ? 'resource' : 'resources'}`}
      folders={childNodes}
      resources={resources}
      currentNode={node}
      createdAt={node.createdAt}
      updatedAt={node.updatedAt}
      previewResourceId={searchParams.preview}
      onPreviewResourceChange={(resId) => {
        navigate({
          to: '/workspaces/$workspaceId/nodes/$nodeId',
          params: { workspaceId, nodeId },
          search: (prev: ContainerSearch) => {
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
