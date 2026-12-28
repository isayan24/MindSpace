import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  ArrowRight,
  RotateCw,
  X,
  Lock,
  Globe,
  ExternalLink,
  ShieldAlert,
  Loader2,
  BookmarkPlus,
  Check,
  Copy,
  Pencil,
  FolderInput,
  Trash2,
  PanelRight,
  GitFork,
  Eye,
  Pin,
  PinOff,
} from 'lucide-react';
import { api, type ResourceItem } from '../../../lib/api';
import { useExplorerModals } from '../../explorer/context/ExplorerModalContext';
import { BrowserCapturePopover } from './BrowserCapturePopover';
import { useScratchpadDock } from '../../scratchpad';

export interface EmbeddedBrowserViewProps {
  initialUrl?: string;
  resourceTitle?: string;
  resource?: ResourceItem;
  onClose?: () => void;
  className?: string;
  defaultWorkspaceId?: string;
  defaultFolderId?: string | null;
  parentFolderName?: string;
  isRightPanelOpen?: boolean;
  onToggleRightPanel?: () => void;
  onEditResource?: (resource: ResourceItem) => void;
  onMoveResource?: (resource: ResourceItem) => void;
  onDeleteResource?: (resource: ResourceItem) => void;
  onSelectResource?: (resource: ResourceItem) => void;
  rightPanelSlot?: React.ReactNode;
  targetViewId?: string;
  onNavigate?: (url: string, title?: string) => void;
  onNewTab?: () => void;
  onCloseTab?: () => void;
  onNewTabWithUrl?: (url: string) => void;
  onEscape?: () => void;
}

export function EmbeddedBrowserView({
  initialUrl = 'https://duckduckgo.com',
  resourceTitle,
  resource,
  onClose,
  className = '',
  defaultWorkspaceId,
  defaultFolderId,
  parentFolderName: _parentFolderName,
  isRightPanelOpen,
  onToggleRightPanel,
  onEditResource,
  onMoveResource,
  onDeleteResource,
  onSelectResource,
  rightPanelSlot,
  targetViewId,
  onNavigate,
  onNewTab,
  onCloseTab,
  onNewTabWithUrl,
  onEscape,
}: EmbeddedBrowserViewProps) {
  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.browser);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const modals = useExplorerModals();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [currentUrl, setCurrentUrl] = useState<string>(initialUrl);
  const currentUrlRef = useRef<string>(initialUrl);
  currentUrlRef.current = currentUrl;
  const [inputUrl, setInputUrl] = useState<string>(initialUrl);
  const [pageTitle, setPageTitle] = useState<string>(resourceTitle || resource?.title || '');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [canGoBack, setCanGoBack] = useState<boolean>(false);
  const [canGoForward, setCanGoForward] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [isCaptureOpen, setIsCaptureOpen] = useState<boolean>(false);
  const [isBranching, setIsBranching] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const isFullScreenRef = useRef(false);
  isFullScreenRef.current = isFullScreen;

  const [isAutoSaved, setIsAutoSaved] = useState<boolean>(false);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastPersistedUrlRef = useRef<string | undefined>(resource?.url);

  const [toastNotification, setToastNotification] = useState<{
    message: string;
    type?: 'success' | 'error' | 'loading';
  } | null>(null);

  // Floating Auto-Hide Omnibar State
  const [isPinned, setIsPinned] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('mindspace:browser-toolbar-pinned') ?? localStorage.getItem('saveme:browser-toolbar-pinned')) === 'true';
    }
    return false;
  });
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const hoverLeaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const togglePin = () => {
    setIsPinned((prev) => {
      const next = !prev;
      localStorage.setItem('mindspace:browser-toolbar-pinned', String(next));
      return next;
    });
  };

  const handleMouseEnterTop = () => {
    if (hoverLeaveTimeoutRef.current) {
      clearTimeout(hoverLeaveTimeoutRef.current);
      hoverLeaveTimeoutRef.current = null;
    }
    setIsHovered(true);
  };

  const handleMouseLeaveTop = () => {
    if (hoverLeaveTimeoutRef.current) {
      clearTimeout(hoverLeaveTimeoutRef.current);
    }
    hoverLeaveTimeoutRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 400);
  };

  const focusOmniboxTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSaveStatusTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isWhiteboardCoveringRef = useRef(false);

  // Keyboard shortcut Ctrl+L to focus URL bar and reveal toolbar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setIsHovered(true);
        setIsInputFocused(true);
        if (focusOmniboxTimerRef.current) clearTimeout(focusOmniboxTimerRef.current);
        focusOmniboxTimerRef.current = setTimeout(() => {
          focusOmniboxTimerRef.current = null;
          inputRef.current?.focus();
          inputRef.current?.select();
        }, 50);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (hoverLeaveTimeoutRef.current) clearTimeout(hoverLeaveTimeoutRef.current);
      if (focusOmniboxTimerRef.current) clearTimeout(focusOmniboxTimerRef.current);
      if (autoSaveStatusTimerRef.current) clearTimeout(autoSaveStatusTimerRef.current);
    };
  }, []);

  const [captureToast, setCaptureToast] = useState<{
    resource: any;
    type: 'TEXT' | 'IMAGE' | 'URL';
    title: string;
  } | null>(null);
  const captureToastTimerRef = useRef<NodeJS.Timeout | null>(null);

  const { data: workspaces } = useQuery({
    queryKey: ['workspaces'],
    queryFn: () => api.workspaces.list(),
    staleTime: 60_000,
  });
  const activeWsId = captureToast?.resource?.workspaceId || defaultWorkspaceId;
  const activeWorkspace = workspaces?.find((w) => w.id === activeWsId);
  const activeWorkspaceName = activeWorkspace?.name || 'Workspace';

  const isInputFocusedRef = useRef(false);
  isInputFocusedRef.current = isInputFocused;
  const isBranchingRef = useRef(false);
  const rafIdRef = useRef<number | null>(null);
  const initialUrlMountedRef = useRef<string>(initialUrl);
  const effectiveViewId = targetViewId || resource?.id || '__freeform__';
  const targetViewIdRef = useRef<string>(effectiveViewId);
  targetViewIdRef.current = effectiveViewId;
  const hasUserNavigatedRef = useRef<boolean>(false);
  const isToolbarVisible = isPinned || isHovered || isInputFocused || isCaptureOpen;

  // Sync container bounds to Electron main process WebContentsView with RAF throttle
  const syncBounds = useCallback(() => {
    if (!isDesktop || !window.mindSpaceDesktop?.browser || !containerRef.current) return;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = requestAnimationFrame(() => {
      if (!containerRef.current || !window.mindSpaceDesktop?.browser) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        window.mindSpaceDesktop.browser.updateBounds({
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    });
  }, [isDesktop]);

  // Re-sync bounds immediately when toolbar toggles between compact 24px and expanded 36px
  useEffect(() => {
    syncBounds();
  }, [isToolbarVisible, syncBounds]);

  const { isOpen: isWhiteboardOpen, isExpanded: isWhiteboardExpanded } = useScratchpadDock();
  isWhiteboardCoveringRef.current = Boolean(isWhiteboardOpen && isWhiteboardExpanded);

  // Hide native WebContentsView when whiteboard is open and maximized to full-screen
  useEffect(() => {
    if (!isDesktop || !window.mindSpaceDesktop?.browser) return;
    if (isWhiteboardOpen && isWhiteboardExpanded) {
      window.mindSpaceDesktop.browser.setVisible(false);
    } else {
      window.mindSpaceDesktop.browser.setVisible(true);
      syncBounds();
    }
  }, [isWhiteboardOpen, isWhiteboardExpanded, isDesktop, syncBounds]);

  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const onNewTabWithUrlRef = useRef(onNewTabWithUrl);
  onNewTabWithUrlRef.current = onNewTabWithUrl;
  const onSelectResourceRef = useRef(onSelectResource);
  onSelectResourceRef.current = onSelectResource;

  // Auto-branching link capture (turns target="_blank" or window.open into a newly saved resource or new tab)
  const handleAutoBranch = useCallback(
    async (targetUrl: string) => {
      if (!targetUrl || targetUrl === 'about:blank' || isBranchingRef.current) return;
      if (onNewTabWithUrlRef.current) {
        onNewTabWithUrlRef.current(targetUrl);
        return;
      }
      isBranchingRef.current = true;
      setIsBranching(true);

      setToastNotification({
        message: 'Capturing new tab as Resource...',
        type: 'loading',
      });

      try {
        const newResource = await api.resources.saveUrl({
          url: targetUrl,
          workspaceId: defaultWorkspaceId,
          parentNodeId: defaultFolderId,
        });

        queryClient.invalidateQueries({ queryKey: ['resources'] });
        queryClient.invalidateQueries({ queryKey: ['workspaces'] });
        queryClient.invalidateQueries({ queryKey: ['nodes'] });

        setToastNotification({
          message: `Branched as resource: ${newResource.title || targetUrl}`,
          type: 'success',
        });
        setTimeout(() => setToastNotification(null), 4000);

        if (onSelectResourceRef.current) {
          onSelectResourceRef.current(newResource);
        }
      } catch (err: any) {
        console.error('Failed to auto-branch link:', err);
        setToastNotification({
          message: `Failed to save branched link: ${err?.message || 'Error'}. Navigating in-place...`,
          type: 'error',
        });
        setTimeout(() => setToastNotification(null), 4000);

        // Fallback: navigate current browser in-place
        if (isDesktop && window.mindSpaceDesktop?.browser) {
          window.mindSpaceDesktop.browser.navigate(targetUrl);
        }
      } finally {
        setIsBranching(false);
        isBranchingRef.current = false;
      }
    },
    [defaultWorkspaceId, defaultFolderId, queryClient, isDesktop]
  );

  const handleAutoBranchRef = useRef(handleAutoBranch);
  handleAutoBranchRef.current = handleAutoBranch;

  // Attach and bind WebContentsView lifecycle
  useEffect(() => {
    if (!isDesktop || !window.mindSpaceDesktop?.browser || !containerRef.current) return;

    const browser = window.mindSpaceDesktop.browser;
    let isAttached = false;
    let isCancelled = false;
    let deferAttempts = 0;
    const maxDeferAttempts = 15; // ~250ms at 60fps
    let deferRafId: number | null = null;

    const attachIfReady = () => {
      if (isCancelled || isAttached || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();

      // On desktop viewports (>= 768px), the content area sits to the right of the sidebar.
      // If layout hasn't stabilized yet, rect.x evaluates to 0, which would place the native
      // WebContentsView over the sidebar. Defer until layout positions container past sidebar.
      const isDesktopViewport = window.innerWidth >= 768;
      if (isDesktopViewport && rect.x < 100 && deferAttempts < maxDeferAttempts) {
        deferAttempts++;
        deferRafId = requestAnimationFrame(attachIfReady);
        return;
      }

      if (rect.width > 0 && rect.height > 0) {
        isAttached = true;
        void browser
          .attach(
            {
              x: Math.round(rect.x),
              y: Math.round(rect.y),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            },
            initialUrlMountedRef.current,
            targetViewIdRef.current,
            defaultWorkspaceId,
            defaultFolderId
          )
          .then(() => {
            if (isCancelled) return;
            syncBounds();
            browser.setWorkspaceContext?.(
              effectiveViewId,
              defaultWorkspaceId || null,
              defaultFolderId || null
            );
          })
          .catch(console.error);
      }
    };

    // Initial attach
    attachIfReady();

    // Post-mount layout calibration: re-sync bounds on subsequent animation frames
    // to catch any flexbox layout reflows or sidebar entrance transitions
    const postMountRafs: number[] = [];
    postMountRafs.push(
      requestAnimationFrame(() => {
        syncBounds();
        postMountRafs.push(
          requestAnimationFrame(() => {
            syncBounds();
          })
        );
      })
    );

    // Watch for size changes (window resize, sidebar toggle, Niri column tiling, right panel toggle)
    const resizeObserver = new ResizeObserver(() => {
      if (!isAttached) {
        attachIfReady();
      } else {
        syncBounds();
      }
    });
    resizeObserver.observe(containerRef.current);
    if (containerRef.current.parentElement) {
      resizeObserver.observe(containerRef.current.parentElement);
    }

    window.addEventListener('resize', syncBounds);

    // Listen to browser lifecycle events from Electron
    const unsubscribeEvents = browser.onEvent((event) => {
      // 1. Strict view isolation: ignore events from any other view
      if (event.viewId && event.viewId !== targetViewIdRef.current) {
        return;
      }

      if (event.type === 'loading') {
        setIsLoading(event.isLoading);
      } else if (event.type === 'navigation') {
        currentUrlRef.current = event.url;
        setCurrentUrl(event.url);
        // Sync ref so subsequent prop updates from database do NOT trigger a reload
        initialUrlMountedRef.current = event.url;
        if (!isInputFocusedRef.current) {
          setInputUrl(event.url);
        }
        if (event.title) {
          setPageTitle(event.title);
        }
        setCanGoBack(event.canGoBack);
        setCanGoForward(event.canGoForward);
        setLoadError(null);
        onNavigateRef.current?.(event.url, event.title);

        // Flag user-driven navigation only when URL genuinely diverges from the stored resource URL
        if (
          lastPersistedUrlRef.current &&
          event.url !== lastPersistedUrlRef.current &&
          event.url !== 'about:blank'
        ) {
          hasUserNavigatedRef.current = true;
        }
      } else if (event.type === 'title') {
        if (event.title) {
          setPageTitle(event.title);
          onNavigateRef.current?.(currentUrlRef.current, event.title);
        }
      } else if (event.type === 'new-window') {
        handleAutoBranchRef.current(event.url);
      } else if (event.type === 'fullscreen') {
        setIsFullScreen(event.isFullScreen);
      } else if (event.type === 'error') {
        setLoadError(`Failed to load page: ${event.errorDescription}`);
      } else if (event.type === 'captured') {
        queryClient.invalidateQueries({ queryKey: ['resources'] });
        queryClient.invalidateQueries({ queryKey: ['workspaces'] });
        queryClient.invalidateQueries({ queryKey: ['node'] });
        setCaptureToast({
          resource: event.resource,
          type: event.captureType,
          title: event.title,
        });
        if (captureToastTimerRef.current) {
          clearTimeout(captureToastTimerRef.current);
        }
        captureToastTimerRef.current = setTimeout(() => {
          setCaptureToast(null);
        }, 5000);
      } else if (event.type === 'capture-error') {
        setToastNotification({
          message: event.error,
          type: 'error',
        });
        setTimeout(() => setToastNotification(null), 4000);
      } else if (event.type === 'new-tab') {
        onNewTabWithUrlRef.current?.(event.url);
      }
    });

    return () => {
      isCancelled = true;
      postMountRafs.forEach((id) => cancelAnimationFrame(id));
      if (deferRafId !== null) {
        cancelAnimationFrame(deferRafId);
      }
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
      if (captureToastTimerRef.current) {
        clearTimeout(captureToastTimerRef.current);
      }
      resizeObserver.disconnect();
      window.removeEventListener('resize', syncBounds);
      unsubscribeEvents();
      browser.detach(effectiveViewId);
    };
  }, [isDesktop, effectiveViewId, syncBounds]);

  // Dynamically update workspace context in the native browser manager when props change
  useEffect(() => {
    if (isDesktop && window.mindSpaceDesktop?.browser?.setWorkspaceContext && effectiveViewId) {
      window.mindSpaceDesktop.browser.setWorkspaceContext(
        effectiveViewId,
        defaultWorkspaceId || null,
        defaultFolderId || null
      );
    }
  }, [isDesktop, effectiveViewId, defaultWorkspaceId, defaultFolderId]);

  // Layered Escape handling: fullscreen -> capture popover -> omnibox focus -> escape to workspace canvas
  useEffect(() => {
    const handleEscape = (e?: KeyboardEvent) => {
      if (isFullScreenRef.current) {
        e?.stopImmediatePropagation();
        return;
      }
      if (isCaptureOpen) {
        e?.stopImmediatePropagation();
        setIsCaptureOpen(false);
        return;
      }
      if (document.activeElement === inputRef.current) {
        e?.stopImmediatePropagation();
        inputRef.current?.blur();
        return;
      }
      if (document.querySelector('[role="dialog"]')) {
        return;
      }
      if (onEscape) {
        e?.stopImmediatePropagation();
        onEscape();
      }
    };

    const handleKeyDownCapture = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleEscape(e);
      }
    };
    const handleDesktopEscape = () => {
      handleEscape();
    };

    window.addEventListener('keydown', handleKeyDownCapture, { capture: true });
    window.addEventListener('mindspace:escape-browser', handleDesktopEscape);
    return () => {
      window.removeEventListener('keydown', handleKeyDownCapture, { capture: true });
      window.removeEventListener('mindspace:escape-browser', handleDesktopEscape);
    };
  }, [isCaptureOpen, onEscape]);

  // Global Browser Keyboard Shortcuts (Ctrl+T / Cmd+T: New Tab, Ctrl+W / Cmd+W: Close Tab)
  // Note: Ctrl+L / Cmd+L is handled by the reveal-and-focus listener above.
  useEffect(() => {
    const handleBrowserShortcuts = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 't') {
          e.preventDefault();
          onNewTab?.();
        } else if (key === 'w') {
          e.preventDefault();
          if (onCloseTab) {
            onCloseTab();
          } else if (onClose) {
            onClose();
          }
        }
      }
    };
    window.addEventListener('keydown', handleBrowserShortcuts);
    return () => window.removeEventListener('keydown', handleBrowserShortcuts);
  }, [onNewTab, onCloseTab, onClose]);

  // Listen for global focus Omnibox shortcut (Ctrl+L / Cmd+L)
  useEffect(() => {
    const handleFocusOmnibox = () => {
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    window.addEventListener('mindspace:focus-omnibox', handleFocusOmnibox);
    return () => window.removeEventListener('mindspace:focus-omnibox', handleFocusOmnibox);
  }, []);

  // Auto-focus Omnibox on initial load for empty search tabs
  useEffect(() => {
    if (initialUrl.includes('duckduckgo.com') && !resource) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [initialUrl, resource]);

  // Sync initial resource url when resource prop is loaded
  useEffect(() => {
    if (resource?.url) {
      lastPersistedUrlRef.current = resource.url;
    }
  }, [resource?.url]);

  // In-place auto-update for saved resources when navigating within the view
  useEffect(() => {
    // 1. Must be on an existing saved resource
    if (!resource?.id || !currentUrl || currentUrl === 'about:blank') return;

    // 2. Strict guard: only update if user actually navigated within this browser view
    if (!hasUserNavigatedRef.current) return;

    // 3. Only update if URL actually changed from what is stored and is a valid web URL
    const isNewNavigation =
      lastPersistedUrlRef.current &&
      currentUrl !== lastPersistedUrlRef.current &&
      (currentUrl.startsWith('http://') || currentUrl.startsWith('https://'));

    if (!isNewNavigation) return;

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        const updatedResource = await api.resources.update(resource.id, {
          url: currentUrl,
          title: pageTitle || undefined,
        });
        hasUserNavigatedRef.current = false;
        lastPersistedUrlRef.current = updatedResource.url || currentUrl;
        initialUrlMountedRef.current = updatedResource.url || currentUrl; // Prevent feedback loop reload

        // Silently update query caches in memory without causing background refetch flashes
        queryClient.setQueriesData<ResourceItem[]>({ queryKey: ['resources'] }, (old) => {
          if (!Array.isArray(old)) return old;
          return old.map((item) => (item.id === updatedResource.id ? { ...item, ...updatedResource } : item));
        });
        queryClient.invalidateQueries({ queryKey: ['resources'], refetchType: 'none' });
        queryClient.invalidateQueries({ queryKey: ['nodes'], refetchType: 'none' });

        setIsAutoSaved(true);
        if (autoSaveStatusTimerRef.current) clearTimeout(autoSaveStatusTimerRef.current);
        autoSaveStatusTimerRef.current = setTimeout(() => {
          autoSaveStatusTimerRef.current = null;
          setIsAutoSaved(false);
        }, 2500);
      } catch (err) {
        console.warn('[AutoSave] Failed to update resource URL:', err);
      }
    }, 1500);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [currentUrl, pageTitle, resource?.id, queryClient]);

  // Automatically hide native browser view if any full-screen modal or dialog is open
  useEffect(() => {
    if (!isDesktop || !window.mindSpaceDesktop?.browser) return;

    let lastVisible = !isWhiteboardCoveringRef.current;
    const checkOverlays = () => {
      const hasModal = Boolean(
        document.querySelector('.fixed.inset-0.z-50, [role="dialog"], [aria-modal="true"]')
      );
      const shouldBeVisible = !hasModal && !isWhiteboardCoveringRef.current;
      if (lastVisible !== shouldBeVisible) {
        lastVisible = shouldBeVisible;
        window.mindSpaceDesktop?.browser?.setVisible(shouldBeVisible);
      }
    };

    const observer = new MutationObserver(checkOverlays);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
    };
  }, [isDesktop]);

  const handleNavigateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputUrl.trim()) return;

    if (isDesktop && window.mindSpaceDesktop?.browser) {
      window.mindSpaceDesktop.browser.navigate(inputUrl.trim());
    } else {
      setCurrentUrl(inputUrl.trim());
    }
  };

  const handleGoBack = () => {
    if (isDesktop && window.mindSpaceDesktop?.browser) {
      window.mindSpaceDesktop.browser.goBack();
    }
  };

  const handleGoForward = () => {
    if (isDesktop && window.mindSpaceDesktop?.browser) {
      window.mindSpaceDesktop.browser.goForward();
    }
  };

  const handleReloadToggle = () => {
    if (!isDesktop || !window.mindSpaceDesktop?.browser) return;
    if (isLoading) {
      window.mindSpaceDesktop.browser.stop();
    } else {
      window.mindSpaceDesktop.browser.reload();
    }
  };

  const handleOpenExternal = () => {
    const target = currentUrl || inputUrl;
    if (isDesktop && window.mindSpaceDesktop?.openExternal) {
      window.mindSpaceDesktop.openExternal(target);
    } else {
      window.open(target, '_blank', 'noopener,noreferrer');
    }
  };

  const handleCopyUrl = async () => {
    const target = currentUrl || inputUrl;
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleManualBranch = () => {
    const target = currentUrl || inputUrl;
    if (target) {
      handleAutoBranch(target);
    }
  };

  const handleEdit = () => {
    if (!resource) return;
    if (onEditResource) onEditResource(resource);
    else modals.openEditResource(resource);
  };

  const handleMove = () => {
    if (!resource) return;
    if (onMoveResource) onMoveResource(resource);
    else modals.openMoveResource(resource);
  };

  const handleDelete = () => {
    if (!resource) return;
    if (isDesktop && window.mindSpaceDesktop?.browser?.destroyView) {
      window.mindSpaceDesktop.browser.destroyView(resource.id);
    }
    if (onDeleteResource) onDeleteResource(resource);
    else modals.openDeleteResource(resource);
  };

  const isSecure = currentUrl.startsWith('https://');

  return (
    <div className={`relative flex flex-1 flex-col h-full w-full overflow-hidden bg-transparent ${className}`}>
      {/* Sleek Browser Topbar Header (Persistent 24px bar that smoothly expands into 36px omnibar on hover/focus/pin) */}
      <div
        onMouseEnter={handleMouseEnterTop}
        onMouseLeave={handleMouseLeaveTop}
        className={`w-full overflow-hidden shrink-0 border-b border-[var(--border-subtle)] bg-[var(--scrim)] backdrop-blur-[9px] select-none z-30 transition-[height] duration-200 ease-out ${
          isToolbarVisible ? 'h-9' : 'h-6'
        }`}
      >
        {isToolbarVisible ? (
          <header className="flex h-9 w-full items-center justify-between px-2.5 select-none gap-2 text-xs">
            {/* Navigation History Controls */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={handleGoBack}
                disabled={!canGoBack || !isDesktop}
                title="Go back (Alt+Left)"
                className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleGoForward}
                disabled={!canGoForward || !isDesktop}
                title="Go forward (Alt+Right)"
                className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleReloadToggle}
                disabled={!isDesktop}
                title={isLoading ? 'Stop loading' : 'Reload page (Ctrl+R)'}
                className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                {isLoading ? (
                  <X className="h-3.5 w-3.5 text-rose-500" />
                ) : (
                  <RotateCw className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {/* Address & Search Bar */}
            <form onSubmit={handleNavigateSubmit} className="flex-1 max-w-xl min-w-0">
              <div className="relative flex items-center">
                <div className="absolute left-2.5 flex items-center pointer-events-none text-[var(--text-muted)]">
                  {isLoading || isBranching ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[var(--primary)]" />
                  ) : isSecure ? (
                    <Lock className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Globe className="h-3 w-3" />
                  )}
                </div>

                <input
                  ref={inputRef}
                  type="text"
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  onFocus={(e) => {
                    setIsInputFocused(true);
                    e.target.select();
                  }}
                  onBlur={() => {
                    setIsInputFocused(false);
                    setInputUrl(currentUrl);
                  }}
                  placeholder="Search or enter web address..."
                  spellCheck={false}
                  autoComplete="off"
                  className="h-6.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] pl-8 pr-16 text-[11px] font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
                />

                <div className="absolute right-2 flex items-center gap-1 text-[var(--text-muted)]">
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    title={isCopied ? 'Copied' : 'Copy URL'}
                    className="p-0.5 hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {isCopied ? <Check className="h-2.5 w-2.5 text-emerald-500" /> : <Copy className="h-2.5 w-2.5" />}
                  </button>
                  <kbd className="text-[9px]">Ctrl+L</kbd>
                </div>
              </div>
            </form>

            {/* Action Controls */}
            <div className="flex items-center gap-1 shrink-0">
              {/* If viewing a saved resource */}
              {resource ? (
                <>
                  {isAutoSaved && (
                    <span className="flex items-center gap-1 rounded-xs bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 text-[10px] font-mono text-emerald-500">
                      <Check className="h-2.5 w-2.5" />
                      <span>Saved</span>
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={handleManualBranch}
                    disabled={isBranching}
                    title="Branch page as a new resource"
                    className="flex h-6 items-center gap-1 rounded-xs border border-[var(--border)] bg-[var(--surface-subtle)] px-2 text-[10.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <GitFork className="h-3 w-3" />
                    <span className="hidden md:inline">Branch</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenExternal}
                    title="Open in system browser"
                    className="flex h-6 w-6 items-center justify-center rounded-xs border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </button>

                  <button
                    type="button"
                    onClick={handleEdit}
                    title="Edit details"
                    className="flex h-6 w-6 items-center justify-center rounded-xs border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>

                  <button
                    type="button"
                    onClick={handleMove}
                    title="Move to folder"
                    className="flex h-6 w-6 items-center justify-center rounded-xs border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <FolderInput className="h-3 w-3" />
                  </button>

                  <button
                    type="button"
                    onClick={handleDelete}
                    title="Delete resource"
                    className="flex h-6 w-6 items-center justify-center rounded-xs border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>

                  {onToggleRightPanel && (
                    <button
                      type="button"
                      onClick={onToggleRightPanel}
                      title={isRightPanelOpen ? 'Hide details panel' : 'Show details panel'}
                      className={`flex h-6 w-6 items-center justify-center rounded-xs border transition-all cursor-pointer ${
                        isRightPanelOpen
                          ? 'border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[var(--primary)]'
                          : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <PanelRight className="h-3 w-3" />
                    </button>
                  )}
                </>
              ) : (
                /* If freeform browser mode */
                <>
                  <button
                    type="button"
                    onClick={() => setIsCaptureOpen((prev) => !prev)}
                    title="Save page to MindSpace"
                    className={`flex h-6 items-center gap-1 rounded-xs border px-2 text-[10.5px] font-medium transition-colors cursor-pointer ${
                      isCaptureOpen
                        ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:border-[var(--primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <BookmarkPlus className="h-3 w-3 text-[var(--primary)]" />
                    <span>Save</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenExternal}
                    title="Open in system browser"
                    className="flex h-6 w-6 items-center justify-center rounded-xs border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </>
              )}

              {/* Pin / Unpin Toolbar Toggle */}
              <button
                type="button"
                onClick={togglePin}
                title={isPinned ? 'Unpin toolbar (Auto-hide)' : 'Pin toolbar (Always visible)'}
                className={`flex h-6 w-6 items-center justify-center rounded-xs border transition-colors cursor-pointer ${
                  isPinned
                    ? 'border-[var(--primary)]/40 bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                {isPinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
              </button>

              {/* Close Button */}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  title={resource ? 'Close preview (Esc)' : 'Close browser (Esc)'}
                  className="flex h-6 w-6 items-center justify-center rounded-xs border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </header>
        ) : (
          <header className="flex h-6 w-full items-center justify-between px-2.5 gap-2 text-[11px] cursor-pointer hover:bg-[var(--surface-hover)] transition-colors">
            {/* Left: Favicon / SSL Lock / Title / Domain */}
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {isLoading || isBranching ? (
                <Loader2 className="h-2.5 w-2.5 animate-spin text-[var(--primary)] shrink-0" />
              ) : isSecure ? (
                <Lock className="h-2.5 w-2.5 text-emerald-500/80 shrink-0" />
              ) : (
                <Globe className="h-2.5 w-2.5 text-[var(--text-muted)] shrink-0" />
              )}
              {resource?.metadata?.favicon ? (
                <img
                  src={resource.metadata.favicon as string}
                  alt=""
                  className="h-3 w-3 shrink-0 rounded-xs object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLElement).style.display = 'none';
                  }}
                />
              ) : null}
              <span className="font-medium text-[var(--text-secondary)] truncate max-w-sm">
                {pageTitle || resourceTitle || currentUrl}
              </span>
              <span className="hidden sm:inline font-mono text-[10px] text-[var(--text-muted)] truncate max-w-[200px]">
                {(() => {
                  try {
                    return currentUrl && currentUrl.startsWith('http')
                      ? new URL(currentUrl).hostname
                      : '';
                  } catch {
                    return '';
                  }
                })()}
              </span>
            </div>

            {/* Right: Sleek Quick Action Icons */}
            <div className="flex items-center gap-1 shrink-0 text-[var(--text-muted)]">
              {resource && isAutoSaved && (
                <span className="flex items-center gap-0.5 text-[9.5px] font-mono text-emerald-500 mr-1">
                  <Check className="h-2.5 w-2.5" />
                  <span>Saved</span>
                </span>
              )}
              <span className="hidden md:inline text-[9.5px] font-mono text-[var(--text-muted)] opacity-60 mr-1">
                Ctrl+L
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePin();
                }}
                title="Pin navigation bar"
                className="flex h-5 w-5 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <Pin className="h-2.5 w-2.5" />
              </button>
              {onClose && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClose();
                  }}
                  title={resource ? 'Close preview (Esc)' : 'Close browser (Esc)'}
                  className="flex h-5 w-5 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          </header>
        )}
      </div>

      {/* In-Browser Freeform Capture Popover */}
      {isCaptureOpen && (
        <BrowserCapturePopover
          url={currentUrl}
          initialTitle={pageTitle}
          defaultWorkspaceId={defaultWorkspaceId}
          defaultFolderId={defaultFolderId}
          onClose={() => setIsCaptureOpen(false)}
          onSuccess={(savedResource, folderName) => {
            setIsCaptureOpen(false);
            setToastNotification({
              message: `Saved to ${folderName || 'MindSpace'}`,
              type: 'success',
            });
            setTimeout(() => setToastNotification(null), 4500);
            if (onSelectResource) {
              onSelectResource(savedResource);
            }
          }}
        />
      )}

      {/* 1-Click Capture Toast Notification */}
      {captureToast && (
        <div className="flex items-center justify-between px-4 py-2 border-b bg-emerald-500/10 border-emerald-500/20 text-xs animate-in slide-in-from-top-1 duration-150 z-20">
          <div className="flex items-center gap-2 overflow-hidden mr-3">
            <Check className="h-4 w-4 shrink-0 text-emerald-500" />
            <div className="flex items-center gap-1.5 truncate">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Saved {captureToast.type === 'TEXT' ? 'snippet' : captureToast.type === 'IMAGE' ? 'image' : 'link'}
              </span>
              <span className="text-[var(--text-muted)] truncate max-w-[200px] sm:max-w-[320px]">
                "{captureToast.title}"
              </span>
              <span className="text-emerald-600/80 dark:text-emerald-400/80 text-[11px]">
                {captureToast.resource.workspaceId ? `→ 📁 ${activeWorkspaceName}` : '→ 📥 Unorganized'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (captureToast.resource.workspaceId) {
                  navigate({
                    to: '/workspaces/$workspaceId',
                    params: { workspaceId: captureToast.resource.workspaceId },
                    search: { preview: captureToast.resource.id },
                  });
                } else {
                  navigate({
                    to: '/unorganized',
                    search: { preview: captureToast.resource.id },
                  });
                }
                setCaptureToast(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Eye className="h-3 w-3" />
              View
            </button>
            <button
              type="button"
              onClick={() => {
                modals.openMoveResource(captureToast.resource);
                setCaptureToast(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            >
              <FolderInput className="h-3 w-3" />
              Move
            </button>
            <button
              type="button"
              onClick={() => setCaptureToast(null)}
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer ml-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Post-Save / Auto-Branch Toast Notification Banner */}
      {toastNotification && (
        <div
          className={`flex items-center justify-between px-4 py-2 border-b text-xs animate-in slide-in-from-top-1 duration-150 ${
            toastNotification.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400'
              : toastNotification.type === 'loading'
              ? 'bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400'
              : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastNotification.type === 'loading' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500" />
            ) : toastNotification.type === 'error' ? (
              <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
            ) : (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            )}
            <span className="font-medium">{toastNotification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastNotification(null)}
            className="p-0.5 rounded cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Load Error Alert (if any) */}
      {loadError && (
        <div className="flex items-center gap-2 px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs text-amber-600 dark:text-amber-400">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span className="truncate flex-1">{loadError}</span>
          <button
            type="button"
            onClick={() => setLoadError(null)}
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 2. Embedded Viewport Canvas Stage & Inspector */}
      <div className="flex flex-1 overflow-hidden">
        {/* Main Browser Stage */}
        <div className="relative flex-1 w-full h-full min-h-[300px] overflow-hidden">
          {/* Electron Native WebContentsView Mount Target */}
          <div
            ref={containerRef}
            id="embedded-browser-mount"
            className="w-full h-full min-h-[300px] bg-transparent"
          />

          {/* Web Fallback (when viewed in browser outside Electron) */}
          {!isDesktop && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-8 bg-[var(--surface)] text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-500 mb-4">
                <Globe className="h-7 w-7" />
              </div>
              <h2 className="text-lg font-bold text-[var(--text-primary)] mb-2">
                {pageTitle || 'Embedded Web Browser'}
              </h2>
              <p className="max-w-md text-xs text-[var(--text-muted)] mb-6 leading-relaxed">
                In-canvas live browsing with session isolation is active in the MindSpace Desktop app.
                In standard browsers, websites enforce X-Frame-Options/CSP restrictions.
              </p>
              <button
                type="button"
                onClick={handleOpenExternal}
                className="btn-editorial py-2 px-4"
              >
                <span>Open in New Tab</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Contextual Right Details Panel (Inspector) */}
        {rightPanelSlot}
      </div>
    </div>
  );
}
