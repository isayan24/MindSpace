import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem } from '../../../../lib/api';
import { Link2, Loader2, AlertCircle } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';
import { SaveLocationPicker } from '../SaveLocationPicker';

export interface SaveUrlDialogProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId?: string;
  parentNodeId?: string | null;
  initialUrl?: string;
  initialTitle?: string;
  onSuccess?: (resource: ResourceItem) => void;
}

export function SaveUrlDialog({
  isOpen,
  onClose,
  workspaceId,
  parentNodeId,
  initialUrl = '',
  initialTitle = '',
  onSuccess,
}: SaveUrlDialogProps) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState(initialUrl);
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>(
    workspaceId ?? ''
  );
  const [targetParentNodeId, setTargetParentNodeId] = useState<string | null>(
    parentNodeId ?? null
  );

  useEffect(() => {
    if (isOpen) {
      setUrl(initialUrl || '');
      setTitle(initialTitle || '');
      setDescription('');
      setErrorMessage(null);
      setTargetWorkspaceId(workspaceId ?? '');
      setTargetParentNodeId(parentNodeId ?? null);
    }
  }, [isOpen, initialUrl, initialTitle, workspaceId, parentNodeId]);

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
      onSuccess?.(savedResource);
      onClose();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || 'Failed to save URL');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setErrorMessage('Please enter a valid URL.');
      return;
    }

    try {
      new URL(trimmedUrl);
    } catch {
      setErrorMessage('Please enter a valid URL starting with http:// or https://');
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

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="lg">
      <DialogHeader
        icon={
          <div className="flex h-10 w-10 items-center justify-center border border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)]">
            <Link2 className="h-5 w-5" />
          </div>
        }
        title="Save Web Link"
        subtitle="Metadata and preview will be scraped automatically"
        onClose={onClose}
      />

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="url" className="text-xs font-semibold text-[var(--text-secondary)]">
            Web URL <span className="text-rose-500">*</span>
          </label>
          <input
            id="url"
            type="url"
            required
            autoFocus
            placeholder="https://example.com/article"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={saveMutation.isPending}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
          />
        </div>

        {/* Location Picker */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[var(--text-secondary)]">
            Save Destination
          </label>
          <SaveLocationPicker
            selectedWorkspaceId={targetWorkspaceId}
            selectedParentNodeId={targetParentNodeId}
            onChange={(wsId, folderId) => {
              setTargetWorkspaceId(wsId);
              setTargetParentNodeId(folderId);
            }}
            disabled={saveMutation.isPending}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="title" className="text-xs font-semibold text-[var(--text-secondary)]">
            Custom Title <span className="font-normal text-[var(--text-muted)]">(optional)</span>
          </label>
          <input
            id="title"
            type="text"
            placeholder="Leave empty to use page title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={saveMutation.isPending}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="notes" className="text-xs font-semibold text-[var(--text-secondary)]">
            Notes or Description <span className="font-normal text-[var(--text-muted)]">(optional)</span>
          </label>
          <textarea
            id="notes"
            rows={3}
            placeholder="Leave empty to use scraped summary"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={saveMutation.isPending}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors resize-none"
          />
        </div>

        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            disabled={saveMutation.isPending}
            className="btn-editorial-ghost py-1.5 px-4"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saveMutation.isPending || !url.trim()}
            className="btn-editorial py-1.5 px-4"
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Scraping & Saving...</span>
              </>
            ) : (
              <span>Save Link</span>
            )}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
