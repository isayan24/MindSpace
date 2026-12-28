import { useState, useMemo } from 'react';
import {
  Highlighter,
  MessageSquare,
  Trash2,
  Pencil,
  Check,
  X,
  LocateFixed,
} from 'lucide-react';
import type { ResourceItem } from '../../../../lib/api';
import type { AnnotationItem } from '../../../../lib/repository';
import { toastStore } from '../../../../components/ui/toast/toastStore';
import {
  useAnnotationsByResource,
  useAnnotationsByUrl,
  useUpdateAnnotation,
  useDeleteAnnotation,
} from '../../../annotations';
import { formatRelativeTime } from '../../../../lib/date';

interface ResourceHighlightsTabProps {
  resource: ResourceItem;
}

const COLOR_STYLES: Record<
  'yellow' | 'green' | 'blue' | 'coral',
  {
    name: string;
    border: string;
    badge: string;
    dot: string;
  }
> = {
  yellow: {
    name: 'Yellow',
    border: 'border-l-amber-400 dark:border-l-amber-500',
    badge: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300/40',
    dot: 'bg-[#fef08a] border-amber-400',
  },
  green: {
    name: 'Green',
    border: 'border-l-emerald-400 dark:border-l-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-300/40',
    dot: 'bg-[#bbf7d0] border-emerald-400',
  },
  blue: {
    name: 'Blue',
    border: 'border-l-sky-400 dark:border-l-sky-500',
    badge: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-300/40',
    dot: 'bg-[#bae6fd] border-sky-400',
  },
  coral: {
    name: 'Coral',
    border: 'border-l-rose-400 dark:border-l-rose-500',
    badge: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300/40',
    dot: 'bg-[#fecdd3] border-rose-400',
  },
};

const ALL_COLORS: Array<'yellow' | 'green' | 'blue' | 'coral'> = ['yellow', 'green', 'blue', 'coral'];

export function ResourceHighlightsTab({ resource }: ResourceHighlightsTabProps) {
  const {
    data: resourceAnns = [],
    isLoading: isLoadingResource,
    isError: isErrorResource,
  } = useAnnotationsByResource(resource.id);
  const {
    data: urlAnns = [],
    isLoading: isLoadingUrl,
    isError: isErrorUrl,
  } = useAnnotationsByUrl(resource.url);

  const updateMutation = useUpdateAnnotation();
  const deleteMutation = useDeleteAnnotation();

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [jumpFeedbackId, setJumpFeedbackId] = useState<string | null>(null);

  // Merge annotations by ID (prioritizing resource-linked instances)
  const annotations = useMemo(() => {
    const map = new Map<string, AnnotationItem>();
    for (const ann of urlAnns) {
      map.set(ann.id, ann);
    }
    for (const ann of resourceAnns) {
      map.set(ann.id, ann);
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [resourceAnns, urlAnns]);

  const isLoading = isLoadingResource && isLoadingUrl;

  const handleStartEditNote = (ann: AnnotationItem) => {
    setEditingNoteId(ann.id);
    setNoteDraft(ann.note || '');
  };

  const handleSaveNote = async (id: string) => {
    try {
      await updateMutation.mutateAsync({
        id,
        data: { note: noteDraft.trim() || null },
      });
      setEditingNoteId(null);
    } catch (err) {
      console.error('Failed to update note:', err);
    }
  };

  const handleChangeColor = async (id: string, color: 'yellow' | 'green' | 'blue' | 'coral') => {
    try {
      await updateMutation.mutateAsync({
        id,
        data: { color },
      });
    } catch (err) {
      console.error('Failed to change color:', err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMutation.mutateAsync(id);
    } catch (err) {
      console.error('Failed to delete annotation:', err);
      toastStore.addToast({
        type: 'error',
        title: 'Delete failed',
        message: err instanceof Error ? err.message : 'Could not delete highlight.',
      });
    }
  };

  const handleJump = async (annId: string) => {
    if (typeof window !== 'undefined' && window.mindSpaceDesktop?.browser?.jumpToAnnotation) {
      const jumped = await window.mindSpaceDesktop.browser.jumpToAnnotation(annId);
      if (jumped) {
        setJumpFeedbackId(annId);
        setTimeout(() => setJumpFeedbackId(null), 1500);
      }
    }
  };

  if (isLoading) {
    return (
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        <div className="h-20 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
        <div className="h-24 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
        <div className="h-20 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
      </div>
    );
  }

  if (annotations.length === 0 && (isErrorResource || isErrorUrl)) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20">
          <Highlighter className="h-6 w-6" />
        </div>
        <h4 className="text-sm font-semibold text-[var(--text-primary)]">Couldn&apos;t Load Highlights</h4>
        <p className="mt-1 text-xs text-[var(--text-secondary)] max-w-xs leading-relaxed">
          Check your connection and try reopening this item.
        </p>
      </div>
    );
  }

  if (annotations.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-subtle)] text-[var(--text-muted)] border border-[var(--border)]">
          <Highlighter className="h-6 w-6" />
        </div>
        <h4 className="text-sm font-semibold text-[var(--text-primary)]">No Highlights Yet</h4>
        <p className="mt-1 text-xs text-[var(--text-secondary)] max-w-xs leading-relaxed">
          Open this webpage in the built-in browser and select any text to create highlights, choose colors, and attach contextual notes.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-4">
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span className="font-semibold uppercase tracking-wider text-[11px]">
          {annotations.length} {annotations.length === 1 ? 'Highlight' : 'Highlights'}
        </span>
        <span>Saved with context</span>
      </div>

      <div className="space-y-3">
        {annotations.map((ann) => {
          const colorStyle = COLOR_STYLES[ann.color] || COLOR_STYLES.yellow;
          const isEditingThisNote = editingNoteId === ann.id;
          const isJumpingThis = jumpFeedbackId === ann.id;

          return (
            <div
              key={ann.id}
              className={`group relative rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3 pl-3.5 border-l-4 ${colorStyle.border} shadow-sm hover:border-[var(--border-strong)] transition-all`}
            >
              {/* Card Header: Color picker & Delete button */}
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${colorStyle.badge}`}
                  >
                    {colorStyle.name}
                  </span>

                  {/* Semantic Color Dots */}
                  <div className="flex items-center gap-1 pl-1">
                    {ALL_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleChangeColor(ann.id, c)}
                        title={`Change to ${c}`}
                        className={`h-3 w-3 rounded-full border transition-transform hover:scale-125 cursor-pointer ${
                          COLOR_STYLES[c].dot
                        } ${ann.color === c ? 'ring-1 ring-offset-1 ring-primary' : 'opacity-70 hover:opacity-100'}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDelete(ann.id)}
                    title="Delete highlight"
                    className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Exact Text Snippet */}
              <blockquote className="text-xs leading-relaxed text-[var(--text-primary)] font-serif italic whitespace-pre-wrap select-text">
                &ldquo;{ann.exactText}&rdquo;
              </blockquote>

              {/* Attached Note Area */}
              <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)]">
                {isEditingThisNote ? (
                  <div className="space-y-2">
                    <textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add an inline note..."
                      rows={2}
                      className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] p-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none resize-none"
                      autoFocus
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingNoteId(null)}
                        className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                        <span>Cancel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveNote(ann.id)}
                        className="btn-editorial py-1 px-2.5 text-[10.5px]"
                      >
                        <Check className="h-3 w-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  </div>
                ) : ann.note ? (
                  <div
                    onClick={() => handleStartEditNote(ann)}
                    title="Click to edit note"
                    className="group/note flex items-start gap-2 rounded-md bg-[var(--surface)] p-2 text-xs border border-[var(--border-subtle)] cursor-pointer hover:border-[var(--border)] transition-colors"
                  >
                    <MessageSquare className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-500" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap break-words leading-relaxed">
                        {ann.note}
                      </p>
                    </div>
                    <Pencil className="h-3 w-3 text-[var(--text-muted)] opacity-0 group-hover/note:opacity-100 transition-opacity shrink-0" />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleStartEditNote(ann)}
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
                  >
                    <MessageSquare className="h-3 w-3" />
                    <span>Add note</span>
                  </button>
                )}
              </div>

              {/* Card Footer: Timestamp and Jump Action */}
              <div className="mt-2.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                <span>
                  {formatRelativeTime(
                    typeof ann.createdAt === 'number' ? new Date(ann.createdAt) : ann.createdAt
                  )}
                </span>

                <button
                  type="button"
                  onClick={() => handleJump(ann.id)}
                  title="Scroll and highlight on active web page"
                  className={`flex items-center gap-1 rounded px-2 py-0.5 font-bold transition-colors cursor-pointer ${
                    isJumpingThis
                      ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--primary)] hover:bg-[var(--primary)]/10'
                  }`}
                >
                  <LocateFixed className="h-3 w-3" />
                  <span>{isJumpingThis ? 'Focused!' : 'Jump to in page'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
