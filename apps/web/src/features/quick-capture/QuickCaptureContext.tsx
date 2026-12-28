import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toastStore } from '../../components/ui/toast/toastStore';
import { createBlankNote, getNoteRouteTarget } from '../notepad/utils/createBlankNote';
import { SaveUrlDialog, SaveTextDialog, SaveImageDialog, SaveFileDialog } from '../resources';
import { QuickCaptureOmnibar, isValidWebUrl } from './QuickCaptureOmnibar';

export { isValidWebUrl };

interface QuickCaptureContextValue {
  openSaveUrl: (options?: {
    url?: string;
    title?: string;
    workspaceId?: string;
    parentNodeId?: string | null;
  }) => void;
  openSaveText: (options?: {
    content?: string;
    title?: string;
    workspaceId?: string;
    parentNodeId?: string | null;
  }) => void;
  openSaveImage: (options?: {
    file?: File | null;
    title?: string;
    workspaceId?: string;
    parentNodeId?: string | null;
  }) => void;
  openSaveFile: (options?: {
    files?: File[] | null;
    workspaceId?: string;
    parentNodeId?: string | null;
  }) => void;
  openOmnibar: () => void;
}

const QuickCaptureContext = createContext<QuickCaptureContextValue | null>(null);

export interface QuickCaptureProviderProps {
  children: React.ReactNode;
  currentWorkspaceId?: string;
  currentFolderId?: string | null;
}

export function QuickCaptureProvider({
  children,
  currentWorkspaceId,
  currentFolderId,
}: QuickCaptureProviderProps) {
  const [isOmnibarOpen, setIsOmnibarOpen] = useState(false);
  const openOmnibar = useCallback(() => setIsOmnibarOpen(true), []);

  const [urlModalOpen, setUrlModalOpen] = useState(false);
  const [urlModalState, setUrlModalState] = useState<{
    url: string;
    title: string;
    workspaceId?: string;
    parentNodeId?: string | null;
  }>({ url: '', title: '' });

  const [textModalOpen, setTextModalOpen] = useState(false);
  const [textModalState, setTextModalState] = useState<{
    content: string;
    title: string;
    workspaceId?: string;
    parentNodeId?: string | null;
  }>({ content: '', title: '' });

  const [imageModalOpen, setImageModalOpen] = useState(false);
  const [imageModalState, setImageModalState] = useState<{
    file: File | null;
    title: string;
    workspaceId?: string;
    parentNodeId?: string | null;
  }>({ file: null, title: '' });

  const [fileModalOpen, setFileModalOpen] = useState(false);
  const [fileModalState, setFileModalState] = useState<{
    files?: File[] | null;
    workspaceId?: string;
    parentNodeId?: string | null;
  }>({});

  const openSaveUrl = useCallback(
    (options?: {
      url?: string;
      title?: string;
      workspaceId?: string;
      parentNodeId?: string | null;
    }) => {
      setUrlModalState({
        url: options?.url ?? '',
        title: options?.title ?? '',
        workspaceId: options?.workspaceId ?? currentWorkspaceId,
        parentNodeId:
          options?.parentNodeId !== undefined
            ? options.parentNodeId
            : (currentFolderId ?? null),
      });
      setUrlModalOpen(true);
    },
    [currentWorkspaceId, currentFolderId],
  );

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const openSaveText = useCallback(
    (options?: {
      content?: string;
      title?: string;
      workspaceId?: string;
      parentNodeId?: string | null;
    }) => {
      // When pasting a text block / prefilled content, keep opening the popup dialog as before
      if (options?.content && options.content.trim().length > 0) {
        setTextModalState({
          content: options.content,
          title: options.title ?? '',
          workspaceId: options.workspaceId ?? currentWorkspaceId,
          parentNodeId:
            options.parentNodeId !== undefined
              ? options.parentNodeId
              : (currentFolderId ?? null),
        });
        setTextModalOpen(true);
        return;
      }

      // For "New Note", create a blank note immediately and open the live Notepad canvas
      const targetWorkspaceId = options?.workspaceId ?? currentWorkspaceId ?? null;
      const targetParentNodeId =
        options?.parentNodeId !== undefined
          ? options.parentNodeId
          : (currentFolderId ?? null);

      void createBlankNote(
        {
          workspaceId: targetWorkspaceId || null,
          parentNodeId: targetParentNodeId,
          title: options?.title,
        },
        queryClient
      )
        .then((created) => {
          const route = getNoteRouteTarget({
            resourceId: created.id,
            workspaceId: created.workspaceId ?? targetWorkspaceId,
            parentNodeId: created.parentNodeId ?? targetParentNodeId,
          });
          void navigate(route as any);
        })
        .catch((err) => {
          console.error('[QuickCaptureContext] Failed to create blank note:', err);
          toastStore.addToast({
            type: 'error',
            title: err instanceof Error ? err.message : 'Failed to create note',
          });
        });
    },
    [currentWorkspaceId, currentFolderId, queryClient, navigate],
  );

  const openSaveImage = useCallback(
    (options?: {
      file?: File | null;
      title?: string;
      workspaceId?: string;
      parentNodeId?: string | null;
    }) => {
      setImageModalState({
        file: options?.file ?? null,
        title: options?.title ?? '',
        workspaceId: options?.workspaceId ?? currentWorkspaceId,
        parentNodeId:
          options?.parentNodeId !== undefined
            ? options.parentNodeId
            : (currentFolderId ?? null),
      });
      setImageModalOpen(true);
    },
    [currentWorkspaceId, currentFolderId],
  );

  const openSaveFile = useCallback(
    (options?: {
      files?: File[] | null;
      workspaceId?: string;
      parentNodeId?: string | null;
    }) => {
      setFileModalState({
        files: options?.files ?? null,
        workspaceId: options?.workspaceId ?? currentWorkspaceId,
        parentNodeId:
          options?.parentNodeId !== undefined
            ? options.parentNodeId
            : (currentFolderId ?? null),
      });
      setFileModalOpen(true);
    },
    [currentWorkspaceId, currentFolderId],
  );

  // Keyboard & Event Listeners for Quick Capture actions (Omnibar, Save Note, Save URL)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        const target = e.target as HTMLElement | null;
        const isOmnibarInput = target?.getAttribute('data-omnibar-input') === 'true' || Boolean(target?.closest('[data-omnibar]'));
        const activeTag = target?.tagName?.toLowerCase();
        if (isOmnibarInput || (activeTag !== 'input' && activeTag !== 'textarea')) {
          e.preventDefault();
          setIsOmnibarOpen((prev) => !prev);
        }
      }
    };

    const handleOpenOmnibar = () => setIsOmnibarOpen((prev) => !prev);
    const handleSaveNote = () => openSaveText();
    const handleSaveUrl = () => openSaveUrl();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mindspace:open-omnibar', handleOpenOmnibar);
    window.addEventListener('mindspace:quick-save-note', handleSaveNote);
    window.addEventListener('mindspace:quick-save-url', handleSaveUrl);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mindspace:open-omnibar', handleOpenOmnibar);
      window.removeEventListener('mindspace:quick-save-note', handleSaveNote);
      window.removeEventListener('mindspace:quick-save-url', handleSaveUrl);
    };
  }, [openSaveText, openSaveUrl]);

  useEffect(() => {
    function isEditableOrNoteContext(el: Element | null): boolean {
      if (!(el instanceof HTMLElement)) return false;
      const isInput =
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT';
      if (isInput) return true;
      return (
        el.isContentEditable ||
        Boolean(el.closest('[contenteditable="true"]')) ||
        Boolean(el.closest('.ProseMirror')) ||
        Boolean(el.closest('[data-note-editor="true"]'))
      );
    }

    function handlePaste(e: ClipboardEvent) {
      // 1. Respect already-handled pastes (e.g., NoteEditor / Excalidraw)
      if (e.defaultPrevented) {
        return;
      }

      // 2. Safety Guard: Do not intercept if user is typing in an input, textarea, select,
      // rich text editor, or anywhere inside the Note Editor canvas (including margins/toolbar)
      const target = e.target as Element | null;
      const activeEl = document.activeElement;
      const isDialogOpen =
        Boolean(document.querySelector('[role="dialog"]')) ||
        Boolean(document.querySelector('.fixed.z-50'));

      if (
        isEditableOrNoteContext(target) ||
        isEditableOrNoteContext(activeEl) ||
        isDialogOpen
      ) {
        return;
      }

      // 2. Check for pasted image in clipboard items/files first!
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              openSaveImage({
                file,
                workspaceId: currentWorkspaceId,
                parentNodeId: currentFolderId ?? null,
              });
              return;
            }
          }
        }
      }

      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          if (files[i].type.startsWith('image/')) {
            e.preventDefault();
            openSaveImage({
              file: files[i],
              workspaceId: currentWorkspaceId,
              parentNodeId: currentFolderId ?? null,
            });
            return;
          }
        }
      }

      // 3. Read plain text from clipboard
      const pastedText = e.clipboardData?.getData('text/plain') ?? '';
      if (!pastedText || !pastedText.trim()) {
        return;
      }

      // 4. Valid global paste outside form controls: intercept
      e.preventDefault();

      const trimmed = pastedText.trim();
      if (isValidWebUrl(trimmed)) {
        const normalizedUrl = trimmed.startsWith('www.')
          ? `https://${trimmed}`
          : trimmed;
        openSaveUrl({
          url: normalizedUrl,
          title: '',
          workspaceId: currentWorkspaceId,
          parentNodeId: currentFolderId ?? null,
        });
      } else {
        // Place all text inside the rich text editor body; title remains empty for manual typing
        openSaveText({
          content: pastedText,
          title: '',
          workspaceId: currentWorkspaceId,
          parentNodeId: currentFolderId ?? null,
        });
      }
    }

    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('paste', handlePaste);
    };
  }, [currentWorkspaceId, currentFolderId, openSaveUrl, openSaveText, openSaveImage]);

  return (
    <QuickCaptureContext.Provider value={{ openSaveUrl, openSaveText, openSaveImage, openSaveFile, openOmnibar }}>
      {children}
      <QuickCaptureOmnibar
        isOpen={isOmnibarOpen}
        onClose={() => setIsOmnibarOpen(false)}
        defaultWorkspaceId={currentWorkspaceId}
        defaultFolderId={currentFolderId}
      />
      <SaveUrlDialog
        isOpen={urlModalOpen}
        onClose={() => setUrlModalOpen(false)}
        workspaceId={urlModalState.workspaceId}
        parentNodeId={urlModalState.parentNodeId}
        initialUrl={urlModalState.url}
        initialTitle={urlModalState.title}
      />
      <SaveTextDialog
        isOpen={textModalOpen}
        onClose={() => setTextModalOpen(false)}
        workspaceId={textModalState.workspaceId}
        parentNodeId={textModalState.parentNodeId}
        initialContent={textModalState.content}
        initialTitle={textModalState.title}
      />
      <SaveImageDialog
        isOpen={imageModalOpen}
        onClose={() => setImageModalOpen(false)}
        workspaceId={imageModalState.workspaceId}
        parentNodeId={imageModalState.parentNodeId}
        initialFile={imageModalState.file}
        initialTitle={imageModalState.title}
      />
      <SaveFileDialog
        isOpen={fileModalOpen}
        onClose={() => setFileModalOpen(false)}
        workspaceId={fileModalState.workspaceId}
        parentNodeId={fileModalState.parentNodeId}
        initialFiles={fileModalState.files}
      />
    </QuickCaptureContext.Provider>
  );
}

export function useQuickCapture() {
  const context = useContext(QuickCaptureContext);
  if (!context) {
    throw new Error('useQuickCapture must be used within a QuickCaptureProvider');
  }
  return context;
}
