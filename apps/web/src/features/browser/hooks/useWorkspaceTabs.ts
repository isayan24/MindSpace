import { useState, useEffect, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { WorkspaceTab } from '../types';
import { tabsStorage } from '../storage/tabsStorage';
import { api, type ResourceItem } from '../../../lib/api';

export function useWorkspaceTabs(workspaceId: string) {
  const queryClient = useQueryClient();
  const [tabs, setTabs] = useState<WorkspaceTab[]>(() => {
    const loadedTabs = tabsStorage.getTabs(workspaceId);
    const savedActiveTabId = tabsStorage.getActiveTabId(workspaceId);
    return loadedTabs.map((t) => ({
      ...t,
      isHibernated: t.id === savedActiveTabId ? false : true,
    }));
  });
  const [activeTabId, setActiveTabId] = useState<string | null>(() => tabsStorage.getActiveTabId(workspaceId));

  const workspaceIdRef = useRef(workspaceId);
  workspaceIdRef.current = workspaceId;
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;

  // Sync state when workspaceId changes
  useEffect(() => {
    const loadedTabs = tabsStorage.getTabs(workspaceId);
    const savedActiveTabId = tabsStorage.getActiveTabId(workspaceId);
    const initializedTabs = loadedTabs.map((t) => ({
      ...t,
      isHibernated: t.id === savedActiveTabId ? false : true,
    }));
    tabsRef.current = initializedTabs;
    setTabs(initializedTabs);
    tabsStorage.saveTabs(workspaceId, initializedTabs);

    const nextActiveId =
      savedActiveTabId && initializedTabs.some((t) => t.id === savedActiveTabId)
        ? savedActiveTabId
        : null;
    activeTabIdRef.current = nextActiveId;
    setActiveTabId(nextActiveId);
  }, [workspaceId]);

  // Persist tabs whenever tabs change
  const persistTabs = useCallback((updatedTabs: WorkspaceTab[]) => {
    tabsRef.current = updatedTabs;
    setTabs(updatedTabs);
    tabsStorage.saveTabs(workspaceIdRef.current, updatedTabs);
  }, []);

  // Persist activeTabId whenever it changes
  const persistActiveTabId = useCallback((tabId: string | null) => {
    activeTabIdRef.current = tabId;
    setActiveTabId(tabId);
    tabsStorage.saveActiveTabId(workspaceIdRef.current, tabId);
  }, []);

  const createTab = useCallback((rawUrl?: unknown, title?: string): WorkspaceTab => {
    const url =
      typeof rawUrl === 'string' && rawUrl.trim().length > 0
        ? rawUrl.trim()
        : 'https://duckduckgo.com';
    const isDuckDuckGo = typeof url === 'string' && url.includes('duckduckgo.com');
    const newTab: WorkspaceTab = {
      id: `tab_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      workspaceId: workspaceIdRef.current,
      url,
      title: title || (isDuckDuckGo ? 'Search' : 'New Tab'),
      lastAccessed: Date.now(),
      isHibernated: false,
      createdAt: Date.now(),
    };

    const updated = [newTab, ...tabsRef.current];
    tabsRef.current = updated;
    setTabs(updated);
    tabsStorage.saveTabs(workspaceIdRef.current, updated);

    persistActiveTabId(newTab.id);
    return newTab;
  }, [persistActiveTabId]);

  const selectTab = useCallback((tabId: string) => {
    const updated = tabsRef.current.map((t) =>
      t.id === tabId
        ? { ...t, lastAccessed: Date.now(), isHibernated: false }
        : t
    );
    tabsRef.current = updated;
    setTabs(updated);
    tabsStorage.saveTabs(workspaceIdRef.current, updated);
    persistActiveTabId(tabId);
  }, [persistActiveTabId]);

  const clearActiveTab = useCallback(() => {
    persistActiveTabId(null);
  }, [persistActiveTabId]);

  const closeTab = useCallback((tabId: string) => {
    // Destroy Chromium view in Electron if running on desktop
    if (typeof window !== 'undefined' && window.mindSpaceDesktop?.browser) {
      window.mindSpaceDesktop.browser.destroyView(tabId).catch(console.error);
    }

    const prev = tabsRef.current;
    const tabIndex = prev.findIndex((t) => t.id === tabId);
    const updated = prev.filter((t) => t.id !== tabId);
    tabsRef.current = updated;
    setTabs(updated);
    tabsStorage.saveTabs(workspaceIdRef.current, updated);

    // If closing the active tab, switch to adjacent tab
    if (activeTabId === tabId) {
      if (updated.length > 0) {
        const nextIndex = Math.min(Math.max(tabIndex, 0), updated.length - 1);
        const nextTab = updated[nextIndex];
        persistActiveTabId(nextTab ? nextTab.id : null);
      } else {
        persistActiveTabId(null);
      }
    }
  }, [activeTabId, persistActiveTabId]);

  const inactivateTab = useCallback(async (tabId: string) => {
    if (typeof window !== 'undefined' && window.mindSpaceDesktop?.browser) {
      await window.mindSpaceDesktop.browser.inactivateView(tabId).catch(console.error);
    }

    const updated = tabsRef.current.map((t) =>
      t.id === tabId ? { ...t, isHibernated: true } : t
    );
    tabsRef.current = updated;
    setTabs(updated);
    tabsStorage.saveTabs(workspaceIdRef.current, updated);

    if (activeTabIdRef.current === tabId) {
      const otherActive = updated.find((t) => t.id !== tabId && !t.isHibernated);
      persistActiveTabId(otherActive ? otherActive.id : null);
    }
  }, [persistActiveTabId]);

  const inactivateOtherTabs = useCallback(async (keepTabId: string) => {
    const prev = tabsRef.current;
    const tabsToInactivate = prev.filter((t) => t.id !== keepTabId);
    if (typeof window !== 'undefined' && window.mindSpaceDesktop?.browser) {
      for (const t of tabsToInactivate) {
        window.mindSpaceDesktop.browser.inactivateView(t.id).catch(console.error);
      }
    }

    const updated = prev.map((t) =>
      t.id !== keepTabId
        ? { ...t, isHibernated: true }
        : { ...t, isHibernated: false, lastAccessed: Date.now() }
    );
    tabsRef.current = updated;
    setTabs(updated);
    tabsStorage.saveTabs(workspaceIdRef.current, updated);
    persistActiveTabId(keepTabId);
  }, [persistActiveTabId]);

  const updateTab = useCallback((tabId: string, updates: Partial<WorkspaceTab>) => {
    const prev = tabsRef.current;
    const existing = prev.find((t) => t.id === tabId);
    if (!existing) return;

    const hasUrlChange = updates.url !== undefined && updates.url !== existing.url;
    const hasTitleChange = updates.title !== undefined && updates.title !== existing.title;
    const hasFaviconChange = updates.favicon !== undefined && updates.favicon !== existing.favicon;
    const hasHibernatedChange = updates.isHibernated !== undefined && updates.isHibernated !== existing.isHibernated;

    if (!hasUrlChange && !hasTitleChange && !hasFaviconChange && !hasHibernatedChange) {
      return;
    }

    const updated = prev.map((t) =>
      t.id === tabId ? { ...t, ...updates, lastAccessed: Date.now() } : t
    );
    tabsRef.current = updated;
    setTabs(updated);
    tabsStorage.saveTabs(workspaceIdRef.current, updated);
  }, []);

  const reorderTabs = useCallback((newTabs: WorkspaceTab[]) => {
    persistTabs(newTabs);
  }, [persistTabs]);

  const openResourceTab = useCallback((resource: ResourceItem): WorkspaceTab => {
    const currentTabs = tabsRef.current;
    const existing = currentTabs.find(
      (t) => t.resourceId === resource.id || (resource.url && t.url === resource.url)
    );

    if (existing) {
      const unhibernatedTab: WorkspaceTab = {
        ...existing,
        resourceId: resource.id,
        title: resource.title || existing.title,
        favicon: (resource.metadata?.favicon as string) || existing.favicon,
        lastAccessed: Date.now(),
        isHibernated: false,
      };

      const updated = currentTabs.map((t) =>
        t.id === existing.id ? unhibernatedTab : t
      );
      tabsRef.current = updated;
      setTabs(updated);
      tabsStorage.saveTabs(workspaceIdRef.current, updated);
      persistActiveTabId(existing.id);
      return unhibernatedTab;
    }

    const newTab: WorkspaceTab = {
      id: `tab_res_${resource.id}`,
      workspaceId: workspaceIdRef.current,
      url: resource.url || 'https://duckduckgo.com',
      title: resource.title || resource.domain || 'Saved Resource',
      favicon: resource.metadata?.favicon as string | undefined,
      resourceId: resource.id,
      lastAccessed: Date.now(),
      isHibernated: false,
      createdAt: Date.now(),
    };

    const updated = [newTab, ...currentTabs];
    tabsRef.current = updated;
    setTabs(updated);
    tabsStorage.saveTabs(workspaceIdRef.current, updated);

    persistActiveTabId(newTab.id);
    return newTab;
  }, [persistActiveTabId]);

  const promoteTab = useCallback(async (
    tabId: string,
    targetFolderId?: string | null
  ): Promise<ResourceItem | null> => {
    const tabToPromote = tabs.find((t) => t.id === tabId);
    if (!tabToPromote) return null;

    try {
      const newResource = await api.resources.saveUrl({
        workspaceId: workspaceIdRef.current,
        parentNodeId: targetFolderId ?? null,
        url: tabToPromote.url,
        title: tabToPromote.title || tabToPromote.url,
      });

      // Invalidate queries so folders and resources update immediately
      queryClient.invalidateQueries({ queryKey: ['resources', workspaceIdRef.current] });
      queryClient.invalidateQueries({ queryKey: ['nodes', workspaceIdRef.current] });
      if (targetFolderId) {
        queryClient.invalidateQueries({ queryKey: ['node', targetFolderId] });
      }

      // Link tab to newly created resource instead of destroying the active view
      updateTab(tabId, {
        resourceId: newResource.id,
        title: newResource.title || tabToPromote.title,
      });
      return newResource;
    } catch (error) {
      console.error('[useWorkspaceTabs] Failed to promote tab to resource:', error);
      throw error;
    }
  }, [tabs, updateTab, queryClient]);

  // Hook desktop 'new-window' IPC events to auto-create temporary tabs
  useEffect(() => {
    if (typeof window === 'undefined' || !window.mindSpaceDesktop?.browser) return;

    const cleanup = window.mindSpaceDesktop.browser.onEvent((event) => {
      if (event.type === 'new-window' && event.url) {
        createTab(event.url);
      }
    });

    return () => {
      cleanup();
    };
  }, [createTab]);

  const activeTab = tabs.find((t) => t.id === activeTabId) || null;

  return {
    tabs,
    activeTabId,
    activeTab,
    createTab,
    openResourceTab,
    selectTab,
    clearActiveTab,
    closeTab,
    inactivateTab,
    inactivateOtherTabs,
    updateTab,
    reorderTabs,
    promoteTab,
  };
}
