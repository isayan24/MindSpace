import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem } from '../../../../lib/api';
import { FileText, Pencil, Loader2, AlertCircle } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';
import { extractNotePreviewText } from '../../../notepad/utils/noteDocument';

export interface EditResourceDialogProps {
  resource: ResourceItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function EditResourceDialog({
  resource,
  isOpen,
  onClose,
  onSuccess,
}: EditResourceDialogProps) {
  const queryClient = useQueryClient();
  const isTextResource = resource?.type === 'TEXT';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (resource && isOpen) {
      setTitle(resource.title || '');
      setDescription(resource.description || '');
      setErrorMessage(null);
    }
  }, [resource, isOpen]);

  const updateMutation = useMutation({
    mutationFn: (data: { title: string; description: string | null }) =>
      api.resources.update(resource!.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      onSuccess?.();
      onClose();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || 'Failed to update resource');
    },
  });

  if (!resource) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage('Title cannot be empty');
      return;
    }

    const strippedContent = isTextResource
      ? extractNotePreviewText(resource.textContent, 160)
      : '';

    const finalDesc =
      description.trim() ||
      (isTextResource && strippedContent.length > 0 ? strippedContent : null);

    setErrorMessage(null);
    updateMutation.mutate({
      title: title.trim(),
      description: finalDesc,
    });
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth={isTextResource ? '2xl' : 'lg'}>
      <DialogHeader
        icon={
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-xl ${
              isTextResource
                ? 'bg-purple-500/10 text-purple-500'
                : 'border border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)]'
            }`}
          >
            {isTextResource ? <FileText className="h-5 w-5" /> : <Pencil className="h-5 w-5" />}
          </div>
        }
        title={isTextResource ? 'Edit Note' : 'Edit Resource'}
        subtitle={
          isTextResource
            ? 'Modify note title and description (edit body and images directly in the notepad)'
            : 'Modify the title or description'
        }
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
          <label htmlFor="edit-title" className="text-xs font-semibold text-[var(--text-secondary)]">
            {isTextResource ? 'Note Title' : 'Title'} <span className="text-rose-500">*</span>
          </label>
          <input
            id="edit-title"
            type="text"
            required
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={updateMutation.isPending}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
          />
        </div>

        {/* Description Input (Available for all resources) */}
        <div className="space-y-1.5">
          <label htmlFor="edit-desc" className="text-xs font-semibold text-[var(--text-secondary)]">
            Description <span className="font-normal text-[var(--text-muted)]">(optional)</span>
          </label>
          <textarea
            id="edit-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={updateMutation.isPending}
            placeholder={isTextResource ? 'Leave empty to auto-derive from content...' : 'Resource description...'}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors resize-none"
          />
        </div>

        {isTextResource && (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-muted)]">
            Open this note in the main workspace canvas to edit its formatted text, checklists, and pasted images.
          </p>
        )}

        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            disabled={updateMutation.isPending}
            className="btn-editorial-ghost py-1.5 px-4"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={updateMutation.isPending || !title.trim()}
            className="btn-editorial py-1.5 px-4"
          >
            {updateMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save Changes</span>
            )}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
