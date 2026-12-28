import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem, type WorkspaceItem, type NodeItem } from '../../../lib/api';
import { SaveLocationPicker } from '../../resources/components/SaveLocationPicker';
import {
  BookmarkPlus,
  Loader2,
  AlertCircle,
  X,
  Globe,
} from 'lucide-react';

export interface BrowserCapturePopoverProps {
  url: string;
  initialTitle: string;
  defaultWorkspaceId?: string;
  defaultFolderId?: string | null;
  onClose: () => void;
  onSuccess: (resource: ResourceItem, folderName?: string) => void;
}

export function BrowserCapturePopover({
  url,
  initialTitle,
  defaultWorkspaceId,
  defaultFolderId,
  onClose,
  onSuccess,
}: BrowserCapturePopoverProps) {
  const queryClient = useQueryClient();

  const [title, setTitle] = useState(initialTitle || '');
  const [description, setDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Workspaces query to resolve default workspace if not provided
  const { data: workspaces = [] } = useQuery<WorkspaceItem[]>({
    queryKey: ['workspaces'],
    queryFn: api.workspaces.list,
  });

  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>(
    defaultWorkspaceId ?? ''
  );
  const [targetParentNodeId, setTargetParentNodeId] = useState<string | null>(
    defaultFolderId ?? null
  );

  // Sync default destination when defaultWorkspaceId or defaultFolderId changes
  useEffect(() => {
    setTargetWorkspaceId(defaultWorkspaceId ?? '');
    setTargetParentNodeId(defaultFolderId ?? null);
  }, [defaultWorkspaceId, defaultFolderId]);

  // Keep title updated if live Electron page title resolves
  useEffect(() => {
    if (initialTitle && !title) {
      setTitle(initialTitle);
    }
  }, [initialTitle, title]);

  // Query nodes for current workspace to determine human-friendly folder name for toast
  const { data: nodes = [] } = useQuery<NodeItem[]>({
    queryKey: ['nodes', targetWorkspaceId, 'all'],
    queryFn: () =>
      targetWorkspaceId
        ? api.nodes.list(targetWorkspaceId, { all: true })
        : Promise.resolve([]),
    enabled: !!targetWorkspaceId,
  });

  // Extract hostname for domain pill
  const domain = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return 'web';
    }
  })();

  const saveMutation = useMutation({
    mutationFn: (data: {
      url: string;
      title?: string;
      description?: string;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }) => api.resources.saveUrl(data),
    onSuccess: (savedResource) => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });

      // Determine folder name for toast
      let destinationName = 'My Saves';
      if (targetParentNodeId) {
        const found = nodes.find((n) => n.id === targetParentNodeId);
        if (found) destinationName = found.name;
      } else if (targetWorkspaceId) {
        const ws = workspaces.find((w) => w.id === targetWorkspaceId);
        if (ws) destinationName = ws.name;
      }

      onSuccess(savedResource, destinationName);
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || 'Failed to save URL');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setErrorMessage('No valid URL to save.');
      return;
    }

    setErrorMessage(null);
    saveMutation.mutate({
      url: trimmedUrl,
      title: title.trim() || undefined,
      description: description.trim() || undefined,
      workspaceId: targetWorkspaceId || null,
      parentNodeId: targetWorkspaceId ? targetParentNodeId : null,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleSubmit(e);
    }
  };

  return (
    <div
      onKeyDown={handleKeyDown}
      className="border-b border-[var(--border)] bg-[var(--surface)] p-4 shadow-md animate-in slide-in-from-top-2 duration-150"
    >
      <form onSubmit={handleSubmit} className="mx-auto max-w-4xl space-y-4">
        {/* Header Bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary)]/10 text-[var(--primary)]">
              <BookmarkPlus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Save to MindSpace
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono">
                <Globe className="h-3 w-3" />
                <span className="truncate max-w-[280px] sm:max-w-md">{url}</span>
                <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.2 text-[10px] text-[var(--text-secondary)]">
                  {domain}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            title="Cancel capture"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="flex items-center gap-2 rounded-lg bg-rose-500/10 p-2.5 text-xs text-rose-500 border border-rose-500/20">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form Fields Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left Column: Title & Notes */}
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Page title"
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Personal Notes / Summary <span className="text-[var(--text-muted)] font-normal">(optional)</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Add thoughts, key takeaways, or context..."
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors resize-none"
              />
            </div>
          </div>

          {/* Right Column: Destination Picker */}
          <div className="space-y-3 flex flex-col justify-between">
            <div>
              <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                Destination Folder
              </label>
              <SaveLocationPicker
                selectedWorkspaceId={targetWorkspaceId}
                selectedParentNodeId={targetParentNodeId}
                onChange={(wsId, parentId) => {
                  setTargetWorkspaceId(wsId);
                  setTargetParentNodeId(parentId);
                }}
                disabled={saveMutation.isPending}
              />
              <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                The resource will be organized under this folder. You can change it anytime.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saveMutation.isPending}
                className="btn-editorial-ghost py-1.5 px-3"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="btn-editorial py-1.5 px-4"
              >
                {saveMutation.isPending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    <span>Save to MindSpace</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
