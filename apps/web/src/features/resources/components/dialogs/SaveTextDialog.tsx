import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem } from '../../../../lib/api';
import { FileText, AlertCircle, Loader2 } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';
import { RichTextEditor } from '../../../editor';
import { SaveLocationPicker } from '../SaveLocationPicker';

export interface SaveTextDialogProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId?: string;
  parentNodeId?: string | null;
  initialTitle?: string;
  initialContent?: string;
  onSuccess?: (resource: ResourceItem) => void;
}

export function SaveTextDialog({
  isOpen,
  onClose,
  workspaceId,
  parentNodeId,
  initialTitle = '',
  initialContent = '',
  onSuccess,
}: SaveTextDialogProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState('');
  const [content, setContent] = useState(initialContent);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [targetWorkspaceId, setTargetWorkspaceId] = useState<string>(
    workspaceId ?? ''
  );
  const [targetParentNodeId, setTargetParentNodeId] = useState<string | null>(
    parentNodeId ?? null
  );

  useEffect(() => {
    if (isOpen) {
      setTitle(initialTitle || '');
      setDescription('');
      setContent(initialContent || '');
      setErrorMessage(null);
      setTargetWorkspaceId(workspaceId ?? '');
      setTargetParentNodeId(parentNodeId ?? null);
    }
  }, [isOpen, initialTitle, initialContent, workspaceId, parentNodeId]);

  const saveMutation = useMutation({
    mutationFn: (data: {
      title: string;
      content: string;
      description?: string | null;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }) => api.resources.saveText(data),
    onSuccess: (savedResource) => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });
      onSuccess?.(savedResource);
      onClose();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || 'Failed to save note');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage('Please enter a note title.');
      return;
    }

    // Strip empty HTML tags to verify actual content
    const strippedContent = content.replace(/<[^>]*>/g, '').trim();
    if (!strippedContent && !content.includes('<img') && !content.includes('<hr')) {
      setErrorMessage('Please enter some content for your note.');
      return;
    }

    // Use custom description or auto-derive concise preview from plain content
    const cleanDesc =
      description.trim() ||
      (strippedContent.length > 160 ? `${strippedContent.slice(0, 160)}…` : strippedContent) ||
      null;

    setErrorMessage(null);
    saveMutation.mutate({
      title: trimmedTitle,
      content,
      description: cleanDesc,
      workspaceId: targetWorkspaceId || null,
      parentNodeId: targetWorkspaceId ? targetParentNodeId : null,
    });
  };

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="2xl"
      className="flex max-h-[90vh] flex-col overflow-hidden"
    >
      <div className="shrink-0">
        <DialogHeader
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500">
              <FileText className="h-5 w-5" />
            </div>
          }
          title="New Note"
          subtitle="Save formatted text, thoughts, or copied snippets"
          onClose={onClose}
        />

        {errorMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-600 dark:text-rose-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {/* Note Title Input (Required) */}
        <div className="space-y-1.5">
          <label htmlFor="note-title" className="text-xs font-semibold text-[var(--text-secondary)]">
            Note Title <span className="text-rose-500">*</span>
          </label>
          <input
            id="note-title"
            type="text"
            required
            autoFocus
            placeholder="e.g., Sprint Planning Notes, Code snippet, Reading takeaway..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={saveMutation.isPending}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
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

        {/* Note Description Input (Optional) */}
        <div className="space-y-1.5">
          <label htmlFor="note-desc" className="text-xs font-semibold text-[var(--text-secondary)]">
            Description <span className="font-normal text-[var(--text-muted)]">(optional summary)</span>
          </label>
          <input
            id="note-desc"
            type="text"
            placeholder="Brief takeaway or summary (auto-generated if empty)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={saveMutation.isPending}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
          />
        </div>

        {/* Rich Text Editor */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[var(--text-secondary)] flex items-center justify-between">
            <span>Note Content <span className="text-rose-500">*</span></span>
            <span className="text-[11px] text-[var(--text-muted)] font-normal">
              Highlight text to format
            </span>
          </label>
          <RichTextEditor
            key={isOpen ? `editor-${initialContent.slice(0, 20)}` : 'closed'}
            content={content}
            onChange={setContent}
            minHeight="200px"
            maxHeight="40vh"
            placeholder="Start writing or paste your text here... Select text for quick formatting."
          />
        </div>
        </div>

        <DialogFooter className="mt-4 shrink-0">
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
            disabled={saveMutation.isPending || !title.trim()}
            className="btn-editorial py-1.5 px-4"
          >
            {saveMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Saving Note...</span>
              </>
            ) : (
              <span>Save Note</span>
            )}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
