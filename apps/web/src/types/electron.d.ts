export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type BrowserEvent =
  | { type: 'loading'; isLoading: boolean; viewId: string }
  | { type: 'navigation'; url: string; title: string; canGoBack: boolean; canGoForward: boolean; viewId: string }
  | { type: 'title'; title: string; viewId: string }
  | { type: 'new-window'; url: string; viewId: string }
  | { type: 'fullscreen'; isFullScreen: boolean; viewId: string }
  | { type: 'error'; errorCode: number; errorDescription: string; validatedURL: string; viewId: string }
  | { type: 'captured'; captureType: 'TEXT' | 'IMAGE' | 'URL'; resource: SqliteResource; title: string; viewId: string }
  | { type: 'capture-error'; error: string; viewId: string }
  | { type: 'new-tab'; url: string; viewId: string };

export interface DesktopBrowserAPI {
  attach: (
    bounds: BrowserBounds,
    initialUrl?: string,
    viewId?: string,
    workspaceId?: string | null,
    parentNodeId?: string | null
  ) => Promise<boolean>;
  setWorkspaceContext?: (
    viewId: string,
    workspaceId: string | null,
    parentNodeId?: string | null
  ) => Promise<boolean>;
  updateBounds: (bounds: BrowserBounds) => Promise<boolean>;
  detach: (viewId?: string) => Promise<boolean>;
  destroyView: (viewId: string) => Promise<boolean>;
  inactivateView: (viewId: string) => Promise<boolean>;
  setVisible: (visible: boolean) => Promise<boolean>;
  navigate: (url: string) => Promise<boolean>;
  goBack: () => Promise<boolean>;
  goForward: () => Promise<boolean>;
  reload: () => Promise<boolean>;
  stop: () => Promise<boolean>;
  jumpToAnnotation: (annotationId: string) => Promise<boolean>;
  onEvent: (callback: (event: BrowserEvent) => void) => () => void;
  onOpenUrlInTab?: (callback: (url: string) => void) => () => void;
}

export interface SqliteWorkspace {
  id: string;
  user_id: string;
  name: string;
  slug: string;
  icon?: string | null;
  color?: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  resource_count?: number;
  node_count?: number;
}

export interface SqliteNode {
  id: string;
  user_id: string;
  workspace_id: string;
  parent_node_id: string | null;
  name: string;
  icon?: string | null;
  color?: string | null;
  node_type: 'MANUAL' | 'SOURCE_GROUP';
  source_group_key: string | null;
  sort_order: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  children_count?: number;
  resource_count?: number;
}

export interface SqliteResource {
  id: string;
  user_id: string;
  workspace_id: string | null;
  parent_node_id: string | null;
  type: 'URL' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'FILE' | 'CANVAS';
  title: string;
  description: string | null;
  url: string | null;
  text_content: string | null;
  object_id: string | null;
  domain: string | null;
  mime_type: string | null;
  metadata: string;
  sort_order: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface SqliteSyncOutbox {
  id: string;
  user_id: string;
  entity_type: 'workspace' | 'node' | 'resource' | 'annotation' | 'scratchpad';
  entity_id: string;
  operation: 'CREATE' | 'UPDATE' | 'MOVE' | 'REORDER' | 'DELETE' | 'UPSERT';
  payload: string;
  created_at: number;
  attempts: number;
  last_attempt_at: number | null;
  error_message: string | null;
  status: 'PENDING' | 'SYNCING' | 'FAILED';
}

export interface SqliteAnnotation {
  id: string;
  user_id: string;
  resource_id: string | null;
  url: string;
  exact_text: string;
  prefix_text: string | null;
  suffix_text: string | null;
  dom_selector: string | null;
  color: string;
  note: string | null;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface SqliteScratchpad {
  id: string;
  workspace_id: string;
  user_id: string;
  elements: string;
  app_state: string;
  files: string;
  version: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
}

export interface NodeDetailResult extends SqliteNode {
  workspace: {
    id: string;
    name: string;
    slug: string;
  };
  children: SqliteNode[];
  ancestors: Array<{ id: string; name: string }>;
}

export interface DesktopDatabaseAPI {
  status: () => Promise<{ isOpen: boolean; path: string; walMode: boolean; pendingOutbox: number; userId: string | null }>;
  workspaces: {
    list: () => Promise<SqliteWorkspace[]>;
    get: (id: string) => Promise<SqliteWorkspace | null>;
    create: (data: {
      id?: string;
      userId?: string;
      name: string;
      slug?: string;
      icon?: string | null;
      color?: string | null;
    }) => Promise<SqliteWorkspace>;
    update: (
      id: string,
      data: { name?: string; slug?: string; icon?: string | null; color?: string | null }
    ) => Promise<SqliteWorkspace | null>;
    delete: (id: string) => Promise<boolean>;
  };
  nodes: {
    list: (workspaceId: string) => Promise<SqliteNode[]>;
    get: (id: string) => Promise<NodeDetailResult | null>;
    create: (data: {
      id?: string;
      userId?: string;
      workspaceId: string;
      parentNodeId?: string | null;
      name: string;
      icon?: string | null;
      color?: string | null;
      nodeType?: 'MANUAL' | 'SOURCE_GROUP';
      sourceGroupKey?: string | null;
      sortOrder?: number;
    }) => Promise<SqliteNode>;
    update: (
      id: string,
      data: { name?: string; icon?: string | null; color?: string | null }
    ) => Promise<SqliteNode | null>;
    move: (id: string, parentNodeId: string | null, workspaceId?: string) => Promise<SqliteNode>;
    reorder: (id: string, sortOrder: number) => Promise<boolean>;
    delete: (id: string) => Promise<boolean>;
  };
  resources: {
    list: (params: { workspaceId?: string | null; parentNodeId?: string | null }) => Promise<SqliteResource[]>;
    get: (id: string) => Promise<SqliteResource | null>;
    saveUrl: (data: {
      id?: string;
      userId?: string;
      workspaceId?: string | null;
      parentNodeId?: string | null;
      url: string;
      title?: string;
      description?: string;
    }) => Promise<SqliteResource>;
    saveText: (data: {
      id?: string;
      userId?: string;
      workspaceId?: string | null;
      parentNodeId?: string | null;
      title: string;
      content: string;
      description?: string | null;
    }) => Promise<SqliteResource>;
    update: (id: string, data: {
      title?: string;
      description?: string | null;
      content?: string;
      url?: string;
      metadata?: Record<string, unknown>;
    }) => Promise<SqliteResource | null>;
    move: (id: string, workspaceId: string | null, parentNodeId: string | null) => Promise<SqliteResource | null>;
    reorder: (id: string, sortOrder: number) => Promise<boolean>;
    delete: (id: string) => Promise<boolean>;
  };
  annotations: {
    listByUrl: (url: string) => Promise<SqliteAnnotation[]>;
    listByResource: (resourceId: string) => Promise<SqliteAnnotation[]>;
    create: (data: {
      id?: string;
      resourceId?: string | null;
      url: string;
      exactText: string;
      prefixText?: string | null;
      suffixText?: string | null;
      domSelector?: string | null;
      color?: 'yellow' | 'green' | 'blue' | 'coral';
      note?: string | null;
    }) => Promise<SqliteAnnotation>;
    update: (id: string, data: {
      color?: 'yellow' | 'green' | 'blue' | 'coral';
      note?: string | null;
      resourceId?: string | null;
    }) => Promise<SqliteAnnotation>;
    delete: (id: string) => Promise<boolean>;
    linkToResource: (url: string, resourceId: string) => Promise<number>;
  };
  batch: {
    move: (data: {
      resourceIds: string[];
      folderIds: string[];
      target: { workspaceId: string | null; parentNodeId: string | null };
    }) => Promise<{ movedResources: number; movedFolders: number }>;
    delete: (data: {
      resourceIds: string[];
      folderIds: string[];
    }) => Promise<{ deletedResources: number; deletedFolders: number }>;
  };
  scratchpads: {
    get: (workspaceId: string) => Promise<SqliteScratchpad | null>;
    save: (
      workspaceId: string,
      data: { elements: unknown[]; appState?: Record<string, unknown>; files?: Record<string, unknown> }
    ) => Promise<SqliteScratchpad>;
  };
  outbox: {
    list: (limit?: number) => Promise<SqliteSyncOutbox[]>;
    getPendingCount: () => Promise<number>;
  };
  seed: (data: {
    userId: string;
    workspaces?: any[];
    nodes?: any[];
    resources?: any[];
  }) => Promise<{ workspacesCount: number; nodesCount: number; resourcesCount: number }>;
  setActiveUser: (userId: string) => Promise<boolean>;
  getActiveUser: () => Promise<string | null>;
}

export interface DesktopSyncStatus {
  status: 'idle' | 'syncing' | 'waking' | 'offline' | 'error';
  pendingCount: number;
  lastSyncAt: number | null;
  errorMessage?: string;
}

export type DesktopSyncEvent =
  | { type: 'synced'; timestamp: number }
  | { type: 'error'; timestamp: number; error?: string };

export interface DesktopSyncAPI {
  status: () => Promise<DesktopSyncStatus>;
  trigger: () => Promise<DesktopSyncStatus>;
  setOnline: (online: boolean) => Promise<boolean>;
  onStateChange: (callback: (state: DesktopSyncStatus) => void) => () => void;
  onSyncEvent: (callback: (event: DesktopSyncEvent) => void) => () => void;
}

export interface DesktopMediaAPI {
  saveObject: (params: {
    buffer: ArrayBuffer | Uint8Array;
    filename: string;
    mimeType: string;
  }) => Promise<{ objectId: string; url: string; mimeType: string; sizeBytes: number }>;
  saveImage: (params: {
    buffer: ArrayBuffer | Uint8Array;
    filename: string;
    mimeType: string;
    title: string;
    description?: string | null;
    workspaceId?: string | null;
    parentNodeId?: string | null;
  }) => Promise<SqliteResource>;
  saveFile: (params: {
    buffer: ArrayBuffer | Uint8Array;
    filename: string;
    mimeType: string;
    title: string;
    description?: string | null;
    workspaceId?: string | null;
    parentNodeId?: string | null;
  }) => Promise<SqliteResource>;
  openInSystemApp: (objectIdOrResourceId: string) => Promise<{ success: boolean; error?: string }>;
  getMediaUrl: (objectId: string) => Promise<string | null>;
  clearCache: () => Promise<{ deletedFiles: number; freedBytes: number }>;
}

export interface DesktopAuthAPI {
  switchUser: (userId: string) => Promise<boolean>;
  signOut: (options?: { purgeData?: boolean }) => Promise<{ success: boolean; purged?: boolean }>;
  getActiveUser: () => Promise<string | null>;
}

export interface DesktopClipboardAPI {
  writeImage: (payload: { dataUrl?: string; buffer?: ArrayBuffer | Uint8Array }) => Promise<boolean>;
}

export interface MindSpaceDesktopAPI {
  isDesktop: boolean;
  platform: string;
  appVersion: string;
  openExternal: (url: string) => Promise<boolean>;
  retryConnection: () => Promise<void>;
  startGoogleAuth: () => Promise<{ success: boolean; error?: string }>;
  toggleDevTools?: () => Promise<boolean>;
  reload?: () => Promise<boolean>;
  setZoom?: (action: 'in' | 'out' | 'reset') => Promise<number>;
  setWindowTheme?: (mode: 'dark' | 'light') => void;
  getAppInfo?: () => Promise<{ version: string; platform: string; arch: string }>;
  onShortcut?: (callback: (shortcut: string) => void) => () => void;
  auth?: DesktopAuthAPI;
  browser?: DesktopBrowserAPI;
  db?: DesktopDatabaseAPI;
  sync?: DesktopSyncAPI;
  media?: DesktopMediaAPI;
  clipboard?: DesktopClipboardAPI;
  contextMenu?: {
    select: (id: string) => void;
    dismiss: () => void;
    onRender: (callback: (items: any[]) => void) => () => void;
  };
}

declare global {
  interface Window {
    mindSpaceDesktop?: MindSpaceDesktopAPI;
  }
}

