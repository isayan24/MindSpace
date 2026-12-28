import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Link from '@tiptap/extension-link';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Code,
  FileCode2,
  ImagePlus,
  Link2,
  Check,
  Loader2,
  AlertCircle,
  CloudOff,
  RemoveFormatting,
} from 'lucide-react';
import type { ResourceItem } from '../../../lib/api';
import { BubbleMenuToolbar } from '../../editor/components/BubbleMenuToolbar';
import {
  useActiveFormatState,
  clearEditorFormatting,
} from '../../editor/hooks/useActiveFormatState';
import { ViewerCenterPortal } from '../../resources/components/viewer/ViewerSlotContext';
import { toastStore } from '../../../components/ui/toast/toastStore';
import { NoteImageExtension } from '../extensions/NoteImageExtension';
import { useNoteEditor } from '../hooks/useNoteEditor';
import {
  countNoteWords,
  parseNoteDocument,
} from '../utils/noteDocument';
import {
  hydrateNoteImages,
  uploadNoteImage,
  validateNoteImageFile,
} from '../utils/noteMediaUtils';
import {
  looksLikeMarkdown,
  markdownToSafeTiptapHtml,
} from '../utils/markdownPaste';
import { dataUrlToFile } from '../../scratchpad/utils/scratchpadMediaUtils';

export interface NoteEditorProps {
  resource: ResourceItem;
  className?: string;
  showTitle?: boolean;
  hoistStatusToTopbar?: boolean;
}

function updateImageNodeByUploadId(
  editor: Editor,
  uploadId: string,
  attrs: Record<string, unknown>
): boolean {
  let updated = false;
  const { state } = editor;
  const tr = state.tr;

  state.doc.descendants((node, pos) => {
    if (node.type.name === 'image' && node.attrs.uploadId === uploadId) {
      tr.setNodeMarkup(pos, undefined, {
        ...node.attrs,
        ...attrs,
      });
      updated = true;
      return false;
    }
    return true;
  });

  if (updated) {
    editor.view.dispatch(tr);
  }
  return updated;
}

function extractImageFilesFromDataTransfer(dt: DataTransfer | null | undefined): File[] {
  if (!dt) return [];
  const files: File[] = [];

  if (dt.items && dt.items.length > 0) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
  }

  if (files.length === 0 && dt.files && dt.files.length > 0) {
    for (const f of Array.from(dt.files)) {
      if (f.type.startsWith('image/')) {
        files.push(f);
      }
    }
  }

  return files;
}

function ToolbarBtn({
  active,
  disabled,
  title: btnTitle,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={btnTitle}
      aria-label={btnTitle}
      aria-pressed={Boolean(active)}
      disabled={disabled}
      onMouseDown={(e) => {
        if (disabled) return;
        e.preventDefault();
        onClick();
      }}
      className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
        active
          ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold cursor-pointer'
          : disabled
          ? 'border-transparent text-[var(--text-muted)]/40 cursor-not-allowed'
          : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer'
      }`}
    >
      {children}
    </button>
  );
}

function NoteToolbar({
  editor,
  onSetLink,
  onPickImage,
  trailing,
}: {
  editor: Editor;
  onSetLink: () => void;
  onPickImage: () => void;
  trailing?: React.ReactNode;
}) {
  const active = useActiveFormatState(editor);

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/70 px-3 py-1.5 shrink-0">
      <ToolbarBtn
        title="Heading 1"
        active={active.h1}
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
      >
        <Heading1 className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Heading 2"
        active={active.h2}
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
      >
        <Heading2 className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Heading 3"
        active={active.h3}
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
      >
        <Heading3 className="h-3.5 w-3.5" />
      </ToolbarBtn>

      <div className="mx-1 h-4 w-px bg-[var(--border)]" />

      <ToolbarBtn
        title="Bold (Ctrl+B)"
        active={active.bold}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Italic (Ctrl+I)"
        active={active.italic}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Strikethrough"
        active={active.strike}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <Strikethrough className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Inline Code"
        active={active.code}
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        <Code className="h-3.5 w-3.5" />
      </ToolbarBtn>

      <div className="mx-1 h-4 w-px bg-[var(--border)]" />

      <ToolbarBtn
        title="Bullet List"
        active={active.bulletList}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <List className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Numbered List"
        active={active.orderedList}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <ListOrdered className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Task Checklist"
        active={active.taskList}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      >
        <ListTodo className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Blockquote"
        active={active.blockquote}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Quote className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn
        title="Code Block"
        active={active.codeBlock}
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
      >
        <FileCode2 className="h-3.5 w-3.5" />
      </ToolbarBtn>

      <div className="mx-1 h-4 w-px bg-[var(--border)]" />

      <ToolbarBtn
        title="Insert / Edit Link"
        active={active.link}
        onClick={onSetLink}
      >
        <Link2 className="h-3.5 w-3.5" />
      </ToolbarBtn>
      <ToolbarBtn title="Insert Image (or paste / drop)" onClick={onPickImage}>
        <ImagePlus className="h-3.5 w-3.5" />
      </ToolbarBtn>

      <div className="mx-1 h-4 w-px bg-[var(--border)]" />

      <ToolbarBtn
        title="Clear formatting (Ctrl+\)"
        disabled={!active.hasAnyFormat}
        onClick={() => clearEditorFormatting(editor)}
      >
        <RemoveFormatting className="h-3.5 w-3.5" />
      </ToolbarBtn>

      {trailing}
    </div>
  );
}

export function NoteEditor({
  resource,
  className = '',
  showTitle = true,
  hoistStatusToTopbar = true,
}: NoteEditorProps) {
  const initialParsed = useMemo(() => {
    const parsed = parseNoteDocument(resource);
    return {
      ...parsed,
      doc: hydrateNoteImages(parsed.doc),
    };
    // Only recompute initial doc when switching to a different note id
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resource.id]);

  const [title, setTitle] = useState(resource.title || 'Untitled Note');
  const [wordCount, setWordCount] = useState(() => countNoteWords(initialParsed.doc));

  const titleRef = useRef(title);
  titleRef.current = title;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const activeBlobUrlsRef = useRef<Set<string>>(new Set());
  const editorRef = useRef<Editor | null>(null);
  const contentWrapperRef = useRef<HTMLDivElement>(null);
  const mouseDownOnBackdropRef = useRef(false);

  const {
    status,
    errorMessage,
    scheduleSave,
    flushSave,
    trackUploadStart,
    trackUploadEnd,
  } = useNoteEditor({ resource });

  // Reset title when switching notes
  useEffect(() => {
    setTitle(resource.title || 'Untitled Note');
  }, [resource.id]);

  // Cancel in-flight image uploads and revoke temporary blob URLs on unmount / note switch
  useEffect(() => {
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    return () => {
      controller.abort();
      for (const blobUrl of activeBlobUrlsRef.current) {
        try {
          URL.revokeObjectURL(blobUrl);
        } catch {
          // ignore
        }
      }
      activeBlobUrlsRef.current.clear();
    };
  }, [resource.id]);

  const insertImageFile = useCallback(
    (editor: Editor, file: File, dropPos?: number) => {
      const validation = validateNoteImageFile(file);
      if (!validation.ok) {
        toastStore.addToast({ type: 'error', title: validation.reason });
        return;
      }

      const uploadId = `note_img_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const blobUrl = URL.createObjectURL(file);
      activeBlobUrlsRef.current.add(blobUrl);

      const nodeAttrs = {
        src: blobUrl,
        alt: file.name || 'Pasted image',
        uploadId,
        uploadStatus: 'uploading',
        uploadError: null,
      };

      if (typeof dropPos === 'number') {
        editor
          .chain()
          .focus()
          .insertContentAt(dropPos, { type: 'image', attrs: nodeAttrs })
          .run();
      } else {
        editor.chain().focus().setImage(nodeAttrs).run();
      }

      trackUploadStart();

      const signal = uploadAbortRef.current?.signal;
      void uploadNoteImage(file, signal)
        .then(({ displayUrl, canonicalUrl }) => {
          if (signal?.aborted || editor.isDestroyed) return;

          const swapped = updateImageNodeByUploadId(editor, uploadId, {
            src: displayUrl || canonicalUrl,
            uploadStatus: 'ready',
            uploadError: null,
          });

          URL.revokeObjectURL(blobUrl);
          activeBlobUrlsRef.current.delete(blobUrl);

          if (swapped) {
            scheduleSave({
              title: titleRef.current,
              doc: editor.getJSON(),
            });
          }
        })
        .catch((err) => {
          if (signal?.aborted || editor.isDestroyed) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;

          const msg = err instanceof Error ? err.message : 'Failed to upload image';
          updateImageNodeByUploadId(editor, uploadId, {
            uploadStatus: 'error',
            uploadError: msg,
          });
          toastStore.addToast({ type: 'error', title: msg });
        })
        .finally(() => {
          trackUploadEnd();
        });
    },
    [scheduleSave, trackUploadEnd, trackUploadStart]
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: 'Start writing… Type # for headings, - for lists, [] for tasks, or paste an image.',
      }),
      Link.configure({
        openOnClick: true,
        autolink: true,
        defaultProtocol: 'https',
        validate: (href) => /^(https?:|mailto:)/i.test(href),
        HTMLAttributes: {
          rel: 'noopener noreferrer nofollow',
          target: '_blank',
          class: 'text-[var(--primary)] underline underline-offset-2 cursor-pointer',
        },
      }),
      TaskList.configure({
        HTMLAttributes: {
          class: 'not-prose space-y-1.5 my-2',
        },
      }),
      TaskItem.configure({
        nested: true,
        HTMLAttributes: {
          class: 'flex items-start gap-2',
        },
      }),
      NoteImageExtension.configure({
        inline: false,
        allowBase64: false,
      }),
    ],
    content: initialParsed.doc,
    editorProps: {
      attributes: {
        class:
          'prose prose-sm sm:prose-base dark:prose-invert max-w-none focus:outline-none text-[var(--text-primary)] min-h-[55vh] leading-relaxed prose-p:my-0.5 prose-headings:mt-5 prose-headings:mb-2 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-code:before:content-none prose-code:after:content-none prose-code:bg-[var(--surface-subtle)] prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-[0.9em] prose-code:font-mono',
      },
      handlePaste: (_view, event) => {
        const currentEditor = editorRef.current;
        if (!currentEditor) return false;

        const imageFiles = extractImageFilesFromDataTransfer(event.clipboardData);
        if (imageFiles.length > 0) {
          event.preventDefault();
          event.stopPropagation();
          for (const file of imageFiles) {
            insertImageFile(currentEditor, file);
          }
          return true;
        }

        // Check for pasted HTML containing inline base64 data:image/ URLs
        const html = event.clipboardData?.getData('text/html');
        if (html && html.includes('data:image/')) {
          const matches = Array.from(
            html.matchAll(/<img[^>]+src=["'](data:image\/[^"']+)["'][^>]*>/gi)
          );
          if (matches.length > 0) {
            event.preventDefault();
            event.stopPropagation();
            for (let i = 0; i < matches.length; i++) {
              const dataUrl = matches[i]?.[1];
              if (!dataUrl) continue;
              const file = dataUrlToFile(dataUrl, `pasted_${Date.now()}_${i}.png`);
              if (file) {
                insertImageFile(currentEditor, file);
              }
            }
            return true;
          }
        }

        // If plain text Markdown is pasted (no rich HTML on clipboard, not inside a code block),
        // parse safely into structured Tiptap nodes just like Obsidian.
        if (!html && !currentEditor.isActive('codeBlock')) {
          const plain = event.clipboardData?.getData('text/plain');
          if (plain && looksLikeMarkdown(plain)) {
            const safeHtml = markdownToSafeTiptapHtml(plain);
            if (safeHtml) {
              event.preventDefault();
              event.stopPropagation();
              currentEditor.chain().focus().insertContent(safeHtml).run();
              return true;
            }
          }
        }

        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        if (moved) return false;
        const currentEditor = editorRef.current;
        if (!currentEditor) return false;

        const imageFiles = extractImageFilesFromDataTransfer(event.dataTransfer);
        if (imageFiles.length === 0) return false;

        event.preventDefault();
        const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
        for (const file of imageFiles) {
          insertImageFile(currentEditor, file, coords?.pos);
        }
        return true;
      },
    },
    onUpdate: ({ editor: activeEditor }) => {
      const json = activeEditor.getJSON();
      setWordCount(countNoteWords(json));
      scheduleSave({
        title: titleRef.current,
        doc: json,
      });
    },
  });

  editorRef.current = editor;

  // Sync editor content only when switching to a different note id after initial mount
  const hydratedResourceIdRef = useRef<string>(resource.id);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (hydratedResourceIdRef.current === resource.id) return;
    hydratedResourceIdRef.current = resource.id;
    editor.commands.setContent(initialParsed.doc, { emitUpdate: false });
    setWordCount(countNoteWords(initialParsed.doc));
  }, [editor, initialParsed.doc, resource.id]);

  // Ctrl/Cmd+S force immediate flush, Ctrl/Cmd+\ clears formatting
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (editor && !editor.isDestroyed) {
          void flushSave({
            title: titleRef.current,
            doc: editor.getJSON(),
          });
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        if (editor && !editor.isDestroyed && editor.isFocused) {
          e.preventDefault();
          clearEditorFormatting(editor);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor, flushSave]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTitle = e.target.value;
    setTitle(nextTitle);
    if (editor && !editor.isDestroyed) {
      scheduleSave({
        title: nextTitle,
        doc: editor.getJSON(),
      });
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      editor?.commands.focus('start');
    }
  };

  const handlePickImage = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (editor && !editor.isDestroyed) {
      for (const file of files) {
        insertImageFile(editor, file);
      }
    }
    e.target.value = '';
  };

  const handleSetLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href as string | undefined;
    const next = window.prompt('Enter URL (https://...)', prev || 'https://');
    if (next === null) return;
    const trimmed = next.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    if (!/^(https?:|mailto:)/i.test(trimmed)) {
      toastStore.addToast({
        type: 'error',
        title: 'Please enter a valid http://, https://, or mailto: URL.',
      });
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
  };

  const statusBadge = (
    <div className="flex items-center gap-2 text-[11px] font-medium">
      {status === 'uploading-media' && (
        <span className="flex items-center gap-1.5 text-[var(--primary)]">
          <Loader2 className="h-3 w-3 animate-spin" />
          Uploading image…
        </span>
      )}
      {status === 'saving' && (
        <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
          <Loader2 className="h-3 w-3 animate-spin" />
          Saving…
        </span>
      )}
      {status === 'saved' && (
        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
          <Check className="h-3 w-3" />
          Saved
        </span>
      )}
      {status === 'offline-saved' && (
        <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400">
          <CloudOff className="h-3 w-3" />
          Saved offline
        </span>
      )}
      {status === 'error' && (
        <span
          className="flex items-center gap-1 text-red-600 dark:text-red-400"
          title={errorMessage || 'Failed to save'}
        >
          <AlertCircle className="h-3 w-3" />
          Save failed
        </span>
      )}
      <span className="text-[var(--text-muted)] hidden sm:inline">
        {wordCount} {wordCount === 1 ? 'word' : 'words'}
      </span>
    </div>
  );

  if (!editor) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8 text-[var(--text-muted)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
      </div>
    );
  }

  return (
    <div
      data-note-editor="true"
      className={`flex flex-col h-full w-full overflow-hidden bg-[var(--surface)] ${className}`}
    >
      {hoistStatusToTopbar && (
        <ViewerCenterPortal>{statusBadge}</ViewerCenterPortal>
      )}

      {/* Hidden file picker for image insertion */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Reactive Sticky Formatting Toolbar */}
      <NoteToolbar
        editor={editor}
        onSetLink={handleSetLink}
        onPickImage={handlePickImage}
        trailing={!hoistStatusToTopbar ? <div className="ml-auto">{statusBadge}</div> : undefined}
      />

      {/* Floating selection toolbar */}
      <BubbleMenuToolbar editor={editor} />

      {/* Scrollable Writing Canvas */}
      <div
        className="flex-1 overflow-y-auto px-5 sm:px-10 md:px-14 py-8 cursor-text"
        onMouseDown={(e) => {
          mouseDownOnBackdropRef.current = e.target === e.currentTarget;
        }}
        onClick={(e) => {
          const startedOnBackdrop = mouseDownOnBackdropRef.current;
          mouseDownOnBackdropRef.current = false;

          // Only jump to the end when clicking genuinely empty space below the note
          // (never hijack text selection drags released in the gutter/margin).
          if (!startedOnBackdrop || e.target !== e.currentTarget) return;
          const activeSelection = window.getSelection()?.toString();
          if (activeSelection && activeSelection.length > 0) return;

          const wrapperRect = contentWrapperRef.current?.getBoundingClientRect();
          if (wrapperRect && e.clientY > wrapperRect.bottom) {
            editor.commands.focus('end');
          }
        }}
      >
        <div ref={contentWrapperRef} className="mx-auto w-full max-w-3xl">
          {showTitle && (
            <input
              type="text"
              value={title}
              onChange={handleTitleChange}
              onKeyDown={handleTitleKeyDown}
              placeholder="Untitled Note"
              className="mb-5 w-full bg-transparent text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none"
            />
          )}

          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
