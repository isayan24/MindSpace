import { describe, it, expect, beforeEach } from 'vitest';
import { tabsStorage } from './tabsStorage';
import type { WorkspaceTab } from '../types';

describe('tabsStorage', () => {
  const store: Record<string, string> = {};

  beforeEach(() => {
    for (const key of Object.keys(store)) {
      delete store[key];
    }

    // Polyfill localStorage for node environment
    (globalThis as any).localStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = String(value);
      },
      removeItem: (key: string) => {
        delete store[key];
      },
      clear: () => {
        for (const key of Object.keys(store)) {
          delete store[key];
        }
      },
    };
  });

  it('returns empty array when no tabs stored', () => {
    expect(tabsStorage.getTabs('ws_1')).toEqual([]);
    expect(tabsStorage.getActiveTabId('ws_1')).toBeNull();
  });

  it('saves and retrieves workspace tabs', () => {
    const tabs: WorkspaceTab[] = [
      {
        id: 'tab_res_1',
        workspaceId: 'ws_1',
        url: 'https://example.com',
        title: 'Example',
        lastAccessed: 1000,
        isHibernated: false,
        createdAt: 1000,
      },
    ];

    tabsStorage.saveTabs('ws_1', tabs);
    expect(tabsStorage.getTabs('ws_1')).toEqual(tabs);
  });

  it('persists and clears active tab ID', () => {
    tabsStorage.saveActiveTabId('ws_1', 'tab_res_1');
    expect(tabsStorage.getActiveTabId('ws_1')).toBe('tab_res_1');

    tabsStorage.saveActiveTabId('ws_1', null);
    expect(tabsStorage.getActiveTabId('ws_1')).toBeNull();
  });

  it('isolates tabs across distinct workspaces', () => {
    const ws1Tabs: WorkspaceTab[] = [
      {
        id: 'tab_ws1',
        workspaceId: 'ws_1',
        url: 'https://ws1.com',
        title: 'WS 1',
        lastAccessed: 100,
        isHibernated: false,
        createdAt: 100,
      },
    ];
    const ws2Tabs: WorkspaceTab[] = [
      {
        id: 'tab_ws2',
        workspaceId: 'ws_2',
        url: 'https://ws2.com',
        title: 'WS 2',
        lastAccessed: 200,
        isHibernated: false,
        createdAt: 200,
      },
    ];

    tabsStorage.saveTabs('ws_1', ws1Tabs);
    tabsStorage.saveActiveTabId('ws_1', 'tab_ws1');

    tabsStorage.saveTabs('ws_2', ws2Tabs);
    tabsStorage.saveActiveTabId('ws_2', 'tab_ws2');

    expect(tabsStorage.getTabs('ws_1')).toEqual(ws1Tabs);
    expect(tabsStorage.getActiveTabId('ws_1')).toBe('tab_ws1');

    expect(tabsStorage.getTabs('ws_2')).toEqual(ws2Tabs);
    expect(tabsStorage.getActiveTabId('ws_2')).toBe('tab_ws2');

    tabsStorage.clearWorkspaceTabs('ws_1');
    expect(tabsStorage.getTabs('ws_1')).toEqual([]);
    expect(tabsStorage.getActiveTabId('ws_1')).toBeNull();

    // ws_2 should remain untouched
    expect(tabsStorage.getTabs('ws_2')).toEqual(ws2Tabs);
    expect(tabsStorage.getActiveTabId('ws_2')).toBe('tab_ws2');
  });
});
