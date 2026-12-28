import { useState, useEffect, useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type WorkspaceItem } from '../../lib/api';
import { SaveLocationPicker } from '../resources/components/SaveLocationPicker';
import {
  Search,
  Globe,
  FileText,
  Folder,
  ArrowRight,
  Check,
  Loader2,
  X,
  Link2,
} from 'lucide-react';

export function isValidWebUrl(text: string): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (trimmed.includes('\n') || trimmed.includes(' ')) return false;

  try {
    const url = new URL(trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    if (trimmed.startsWith('www.')) {
      try {
        const urlWithHttps = new URL(`https://${trimmed}`);
        return urlWithHttps.protocol === 'http:' || urlWithHttps.protocol === 'https:';
      } catch {
        return false;
      }
    }
    return false;
  }
}

const EMPTY_WORKSPACES: WorkspaceItem[] = Object.freeze([]) as unknown as WorkspaceItem[];

interface QuickCaptureOmnibarProps {
  isOpen: boolean;
  onClose: () => void;
  defaultWorkspaceId?: string;
  defaultFolderId?: string | null;
}

export function QuickCaptureOmnibar({
  isOpen,
  onClose,
  defaultWorkspaceId,
  defaultFolderId,
}: QuickCaptureOmnibarProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [inputVal, setInputVal] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [targetWorkspaceId, setTargetWorkspaceId] = useState(defaultWorkspaceId || '');
  const [targetFolderId, setTargetFolderId] = useState<string | null>(defaultFolderId || null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Sync defaults
  useEffect(() => {
    if (defaultWorkspaceId) setTargetWorkspaceId(defaultWorkspaceId);
    if (defaultFolderId !== undefined) setTargetFolderId(defaultFolderId);
  }, [defaultWorkspaceId, defaultFolderId]);

  // Focus on open
  useEffect(() => {
    if (isOpen) {
      setInputVal('');
      setNoteTitle('');
      setFeedback(null);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Fetch workspaces for quick navigation
  const { data: workspaces = EMPTY_WORKSPACES } = useQuery<WorkspaceItem[]>({
    queryKey: ['workspaces'],
    queryFn: () => api.workspaces.list(),
    enabled: isOpen,
  });

  const isUrl = isValidWebUrl(inputVal);

  // Mutation for saving URL
  const saveUrlMutation = useMutation({
    mutationFn: (data: { url: string; title?: string; workspaceId?: string | null; parentNodeId?: string | null }) =>
      api.resources.saveUrl(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      setFeedback('Saved link successfully');
      setTimeout(() => {
        onClose();
      }, 700);
    },
  });

  // Mutation for saving Text Note
  const saveTextMutation = useMutation({
    mutationFn: (data: { title: string; content: string; workspaceId?: string | null; parentNodeId?: string | null }) =>
      api.resources.saveText(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      setFeedback('Saved note successfully');
      setTimeout(() => {
        onClose();
      }, 700);
    },
  });

  const isSaving = saveUrlMutation.isPending || saveTextMutation.isPending;

  const handleSave = () => {
    if (!inputVal.trim() || isSaving) return;

    if (isUrl) {
      let finalUrl = inputVal.trim();
      if (finalUrl.startsWith('www.')) finalUrl = `https://${finalUrl}`;
      saveUrlMutation.mutate({
        url: finalUrl,
        title: noteTitle.trim() || undefined,
        workspaceId: targetWorkspaceId || null,
        parentNodeId: targetWorkspaceId ? targetFolderId : null,
      });
    } else {
      saveTextMutation.mutate({
        title: noteTitle.trim() || inputVal.slice(0, 40).trim() || 'Quick Note',
        content: inputVal.trim(),
        workspaceId: targetWorkspaceId || null,
        parentNodeId: targetWorkspaceId ? targetFolderId : null,
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleSave();
    }
  };

  // Filter workspaces based on input if not URL
  const matchedWorkspaces = !isUrl && inputVal.trim().length > 0
    ? workspaces.filter((w) => w.name.toLowerCase().includes(inputVal.toLowerCase()))
    : [];

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-[var(--scrim-modal)] backdrop-blur-[6px] select-none"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
      />

      <div
        className="reg-plate relative z-10 w-full max-w-xl rounded-modal border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface)] shadow-elevated overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Search / Input Header */}
        <div className="flex items-center gap-2.5 border-b-[length:var(--theme-border-width,1px)] border-[var(--border)] px-3.5 py-3 bg-[var(--surface-well)]">
          <div className="shrink-0 text-[var(--text-muted)]">
            {isUrl ? (
              <Link2 className="h-4 w-4 text-[var(--primary)]" />
            ) : inputVal.trim().length > 0 ? (
              <FileText className="h-4 w-4 text-[var(--primary)]" />
            ) : (
              <Search className="h-4 w-4" />
            )}
          </div>

          <input
            ref={inputRef}
            data-omnibar-input="true"
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="Paste any link, type a note, or search workspaces..."
            className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />

          {inputVal && (
            <button
              type="button"
              onClick={() => setInputVal('')}
              className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <kbd>Esc</kbd>
          </div>
        </div>

        {/* Feedback Message */}
        {feedback && (
          <div className="flex items-center gap-2 border-b border-[var(--image)]/30 bg-[var(--image-soft)] px-3.5 py-2 text-xs text-[var(--image)] font-medium">
            <Check className="h-3.5 w-3.5" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Contextual Body */}
        <div className="p-3.5 space-y-3 max-h-[60vh] overflow-y-auto">
          {/* A. If URL detected: Link Mode */}
          {isUrl && (
            <div className="space-y-3">
              <div className="rounded-card border border-[var(--border-subtle)] bg-[var(--surface-well)] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold text-[var(--primary)]">Web Bookmark</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">Auto-detected URL</span>
                </div>
                <div>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Optional title (will auto-fetch from page if empty)"
                    className="w-full rounded-input border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none"
                  />
                </div>
              </div>

              {/* Destination Picker */}
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] mb-1">
                  Save Destination
                </label>
                <SaveLocationPicker
                  selectedWorkspaceId={targetWorkspaceId}
                  selectedParentNodeId={targetFolderId}
                  onChange={(wsId, folderId) => {
                    setTargetWorkspaceId(wsId);
                    setTargetFolderId(folderId);
                  }}
                  disabled={isSaving}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-[var(--text-muted)]">
                  Press <kbd>Ctrl+Enter</kbd> to save immediately
                </span>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="btn-editorial py-1.5 px-3"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  <span>Save Bookmark</span>
                </button>
              </div>
            </div>
          )}

          {/* B. If Text Note Mode */}
          {!isUrl && inputVal.trim().length > 0 && (
            <div className="space-y-3">
              <div className="rounded-card border border-[var(--border-subtle)] bg-[var(--surface-well)] p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] font-semibold text-[var(--primary)]">Quick Note</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">Rich text capture</span>
                </div>
                <div>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Note title"
                    className="w-full rounded-input border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none mb-1.5"
                  />
                  <div className="rounded-input border border-[var(--border)] bg-[var(--surface)] p-2 text-xs font-mono text-[var(--text-primary)] max-h-24 overflow-y-auto">
                    {inputVal}
                  </div>
                </div>
              </div>

              {/* Destination Picker */}
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] mb-1">
                  Save Destination
                </label>
                <SaveLocationPicker
                  selectedWorkspaceId={targetWorkspaceId}
                  selectedParentNodeId={targetFolderId}
                  onChange={(wsId, folderId) => {
                    setTargetWorkspaceId(wsId);
                    setTargetFolderId(folderId);
                  }}
                  disabled={isSaving}
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-[var(--text-muted)]">
                  Press <kbd>Ctrl+Enter</kbd> to save note
                </span>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="btn-editorial py-1.5 px-3"
                >
                  {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  <span>Save Note</span>
                </button>
              </div>

              {/* Matched Workspaces */}
              {matchedWorkspaces.length > 0 && (
                <div className="pt-2 border-t border-[var(--border-subtle)]">
                  <span className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase block mb-1.5">
                    Jump to Workspace
                  </span>
                  <div className="space-y-1">
                    {matchedWorkspaces.map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate({ to: '/workspaces/$workspaceId', params: { workspaceId: ws.id } });
                        }}
                        className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Folder className="h-3.5 w-3.5 text-amber-500/80" />
                          <span>{ws.name}</span>
                        </div>
                        <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* C. Empty Initial State: Quick Actions */}
          {!isUrl && inputVal.trim().length === 0 && (
            <div className="space-y-3">
              <div>
                <span className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase block mb-1.5">
                  Quick Actions
                </span>
                <div className="space-y-1">
                  <div className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs text-[var(--text-muted)] bg-[var(--surface-subtle)]">
                    <div className="flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5" />
                      <span>Paste URL anywhere to bookmark</span>
                    </div>
                    <kbd>Ctrl+V</kbd>
                  </div>
                  <div className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-xs text-[var(--text-muted)] bg-[var(--surface-subtle)]">
                    <div className="flex items-center gap-2">
                      <FileText className="h-3.5 w-3.5" />
                      <span>Type anything above to save a rich note</span>
                    </div>
                    <kbd>Type...</kbd>
                  </div>
                </div>
              </div>

              {workspaces.length > 0 && (
                <div>
                  <span className="text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase block mb-1.5">
                    Recent Workspaces
                  </span>
                  <div className="space-y-0.5">
                    {workspaces.slice(0, 5).map((ws) => (
                      <button
                        key={ws.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate({ to: '/workspaces/$workspaceId', params: { workspaceId: ws.id } });
                        }}
                        className="flex w-full items-center justify-between rounded-md px-2 py-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <Folder className="h-3.5 w-3.5 text-amber-500/80" />
                          <span>{ws.name}</span>
                        </div>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {ws._count?.resources ?? 0} saves
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
