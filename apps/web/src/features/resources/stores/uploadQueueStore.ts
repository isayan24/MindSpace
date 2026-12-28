import { useSyncExternalStore } from 'react';
import { api, type ResourceItem } from '../../../lib/api';
import { getQueryClient } from '../../../lib/query-client';

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export interface UploadQueueItem {
  id: string;
  file: File;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  title: string;
  workspaceId?: string | null;
  parentNodeId?: string | null;
  progress: number; // 0 - 100
  status: 'pending' | 'uploading' | 'completed' | 'error';
  error?: string;
  savedResource?: ResourceItem;
  createdAt: number;
}

export interface UploadQueueState {
  items: UploadQueueItem[];
  isMinimized: boolean;
  isOpen: boolean;
}

type Listener = () => void;

function cleanFilenameToTitle(filename: string): string {
  const withoutExt = filename.replace(/\.[^/.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').trim() || filename;
}

class UploadQueueStore {
  private items: UploadQueueItem[] = [];
  private isMinimized: boolean = false;
  private isOpen: boolean = false;
  private activeUploads: number = 0;
  private maxConcurrency: number = 3;
  private generation: number = 0;
  private progressIntervals = new Map<string, ReturnType<typeof setInterval>>();
  private abortControllers = new Map<string, AbortController>();
  private listeners = new Set<Listener>();

  private snapshot: UploadQueueState = {
    items: [],
    isMinimized: false,
    isOpen: false,
  };

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): UploadQueueState => {
    return this.snapshot;
  };

  private notify(): void {
    this.snapshot = {
      items: [...this.items],
      isMinimized: this.isMinimized,
      isOpen: this.isOpen,
    };
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[UploadQueueStore] Listener error:', err);
      }
    }
  }

  public enqueueFiles(
    files: File[],
    target: { workspaceId?: string | null; parentNodeId?: string | null }
  ): void {
    if (!files || files.length === 0) return;

    const newItems: UploadQueueItem[] = files.map((file) => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const filename = file.name || 'document';
      const sizeBytes = file.size;
      const mimeType = file.type || 'application/octet-stream';
      const title = cleanFilenameToTitle(filename);

      // Validate constraints immediately
      if (mimeType.toLowerCase().startsWith('video/')) {
        return {
          id,
          file,
          filename,
          sizeBytes,
          mimeType,
          title,
          workspaceId: target.workspaceId || null,
          parentNodeId: target.parentNodeId || null,
          progress: 0,
          status: 'error',
          error: 'Video files are not currently supported.',
          createdAt: Date.now(),
        };
      }

      if (sizeBytes > MAX_FILE_SIZE) {
        return {
          id,
          file,
          filename,
          sizeBytes,
          mimeType,
          title,
          workspaceId: target.workspaceId || null,
          parentNodeId: target.parentNodeId || null,
          progress: 0,
          status: 'error',
          error: `File size exceeds 50 MB limit (${(sizeBytes / (1024 * 1024)).toFixed(1)} MB).`,
          createdAt: Date.now(),
        };
      }

      return {
        id,
        file,
        filename,
        sizeBytes,
        mimeType,
        title,
        workspaceId: target.workspaceId || null,
        parentNodeId: target.parentNodeId || null,
        progress: 0,
        status: 'pending',
        createdAt: Date.now(),
      };
    });

    this.items = [...newItems, ...this.items];
    this.isOpen = true;
    this.isMinimized = false;
    this.notify();

    this.processQueue();
  }

  public retry(id: string): void {
    const item = this.items.find((i) => i.id === id);
    if (!item || item.status !== 'error') return;

    if (item.file.size > MAX_FILE_SIZE) {
      item.error = `File size exceeds 50 MB limit.`;
      item.status = 'error';
      this.notify();
      return;
    }

    if (item.file.type.toLowerCase().startsWith('video/')) {
      item.error = 'Video files are not currently supported.';
      item.status = 'error';
      this.notify();
      return;
    }

    item.status = 'pending';
    item.progress = 0;
    item.error = undefined;
    this.isOpen = true;
    this.notify();

    this.processQueue();
  }

  public remove(id: string): void {
    this.clearProgressInterval(id);
    const controller = this.abortControllers.get(id);
    if (controller) {
      controller.abort();
      this.abortControllers.delete(id);
    }
    this.items = this.items.filter((i) => i.id !== id);
    if (this.items.length === 0) {
      this.isOpen = false;
    }
    this.notify();
  }

  public clearCompleted(): void {
    this.items = this.items.filter((i) => i.status !== 'completed');
    if (this.items.length === 0) {
      this.isOpen = false;
    }
    this.notify();
  }

  public toggleMinimized(): void {
    this.isMinimized = !this.isMinimized;
    this.notify();
  }

  public close(): void {
    this.isOpen = false;
    this.notify();
  }

  public reset(): void {
    for (const interval of this.progressIntervals.values()) {
      clearInterval(interval);
    }
    this.progressIntervals.clear();
    for (const controller of this.abortControllers.values()) {
      controller.abort();
    }
    this.abortControllers.clear();
    this.generation++;
    this.items = [];
    this.isMinimized = false;
    this.isOpen = false;
    this.activeUploads = 0;
    this.notify();
  }

  private clearProgressInterval(id: string): void {
    const interval = this.progressIntervals.get(id);
    if (interval) {
      clearInterval(interval);
      this.progressIntervals.delete(id);
    }
  }

  private processQueue(): void {
    while (this.activeUploads < this.maxConcurrency) {
      const nextItem = this.items.find((i) => i.status === 'pending');
      if (!nextItem) break;
      void this.startUpload(nextItem);
    }
  }

  private async startUpload(nextItem: UploadQueueItem): Promise<void> {
    const runGeneration = this.generation;
    const abortController = new AbortController();
    this.abortControllers.set(nextItem.id, abortController);
    this.activeUploads++;
    nextItem.status = 'uploading';
    nextItem.progress = 10;
    this.notify();

    // If a subscriber synchronously removed/reset this item during notify(), bail before starting I/O
    if (abortController.signal.aborted || this.generation !== runGeneration) {
      if (this.abortControllers.get(nextItem.id) === abortController) {
        this.abortControllers.delete(nextItem.id);
      }
      if (this.generation === runGeneration) {
        this.activeUploads = Math.max(0, this.activeUploads - 1);
      }
      return;
    }

    // Progress simulation interval while network request executes
    this.clearProgressInterval(nextItem.id);
    const progressInterval = setInterval(() => {
      if (this.generation !== runGeneration || abortController.signal.aborted) {
        this.clearProgressInterval(nextItem.id);
        return;
      }
      if (nextItem.status === 'uploading' && nextItem.progress < 90) {
        nextItem.progress = Math.min(90, nextItem.progress + 15);
        this.notify();
      }
    }, 300);
    this.progressIntervals.set(nextItem.id, progressInterval);

    try {
      const formData = new FormData();
      formData.append('file', nextItem.file);
      formData.append('title', nextItem.title);
      if (nextItem.workspaceId) {
        formData.append('workspaceId', nextItem.workspaceId);
      }
      if (nextItem.parentNodeId) {
        formData.append('parentNodeId', nextItem.parentNodeId);
      }

      let saved: ResourceItem;
      const isImage = nextItem.file.type.startsWith('image/');

      if (isImage) {
        saved = await api.resources.uploadImage(formData, { signal: abortController.signal });
      } else {
        saved = await api.resources.uploadFile(formData, { signal: abortController.signal });
      }

      this.clearProgressInterval(nextItem.id);
      if (this.generation !== runGeneration || abortController.signal.aborted) return;
      nextItem.progress = 100;
      nextItem.status = 'completed';
      nextItem.savedResource = saved;

      const qc = getQueryClient();
      qc.invalidateQueries({ queryKey: ['resources'] });
      qc.invalidateQueries({ queryKey: ['workspaces'] });
      qc.invalidateQueries({ queryKey: ['nodes'] });
    } catch (err: any) {
      this.clearProgressInterval(nextItem.id);
      if (this.generation !== runGeneration || abortController.signal.aborted || err?.name === 'AbortError') {
        return;
      }
      nextItem.status = 'error';
      nextItem.error = err?.message || 'Failed to upload file.';
    } finally {
      this.clearProgressInterval(nextItem.id);
      if (this.abortControllers.get(nextItem.id) === abortController) {
        this.abortControllers.delete(nextItem.id);
      }
      if (this.generation === runGeneration) {
        this.activeUploads = Math.max(0, this.activeUploads - 1);
        this.notify();
        this.processQueue();
      }
    }
  }
}

export const uploadQueueStore = new UploadQueueStore();

export function useUploadQueue(): UploadQueueState {
  return useSyncExternalStore(
    uploadQueueStore.subscribe,
    uploadQueueStore.getSnapshot,
    uploadQueueStore.getSnapshot
  );
}
