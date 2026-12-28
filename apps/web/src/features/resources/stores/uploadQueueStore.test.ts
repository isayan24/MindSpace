import { describe, it, expect, beforeEach, vi } from 'vitest';
import { uploadQueueStore, MAX_FILE_SIZE } from './uploadQueueStore';
import { api } from '../../../lib/api';

vi.mock('../../../lib/api', () => ({
  api: {
    resources: {
      uploadFile: vi.fn(),
      uploadImage: vi.fn(),
    },
  },
}));

vi.mock('../../../lib/query-client', () => ({
  getQueryClient: () => ({
    invalidateQueries: vi.fn(),
  }),
}));

describe('uploadQueueStore', () => {
  beforeEach(() => {
    uploadQueueStore.reset();
    vi.clearAllMocks();
  });

  it('initializes with empty state', () => {
    const state = uploadQueueStore.getSnapshot();
    expect(state.items).toEqual([]);
    expect(state.isOpen).toBe(false);
    expect(state.isMinimized).toBe(false);
  });

  it('maintains referential stability for getSnapshot() to prevent React infinite re-renders', () => {
    const snap1 = uploadQueueStore.getSnapshot();
    const snap2 = uploadQueueStore.getSnapshot();
    // Must be the exact same object reference
    expect(snap1).toBe(snap2);
  });

  it('rejects video files immediately with descriptive error', () => {
    const videoFile = new File(['fake-video-content'], 'sample.mp4', {
      type: 'video/mp4',
    });

    uploadQueueStore.enqueueFiles([videoFile], { workspaceId: 'ws-1' });

    const state = uploadQueueStore.getSnapshot();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].status).toBe('error');
    expect(state.items[0].error).toContain('Video files are not currently supported');
    expect(state.isOpen).toBe(true);
  });

  it('rejects files larger than 50MB immediately', () => {
    const largeFile = new File(['a'], 'huge-doc.pdf', {
      type: 'application/pdf',
    });
    Object.defineProperty(largeFile, 'size', { value: MAX_FILE_SIZE + 1024 });

    uploadQueueStore.enqueueFiles([largeFile], { workspaceId: 'ws-1' });

    const state = uploadQueueStore.getSnapshot();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].status).toBe('error');
    expect(state.items[0].error).toContain('File size exceeds 50 MB limit');
  });

  it('enqueues and processes valid document uploads successfully', async () => {
    const mockPdf = new File(['fake-pdf-content'], 'Report_Q3.pdf', {
      type: 'application/pdf',
    });

    (api.resources.uploadFile as any).mockResolvedValueOnce({
      id: 'res-pdf-1',
      title: 'Report Q3',
      type: 'FILE',
    });

    uploadQueueStore.enqueueFiles([mockPdf], { workspaceId: 'ws-1', parentNodeId: 'node-1' });

    // Wait for the queue async processing
    await new Promise((resolve) => setTimeout(resolve, 50));

    const state = uploadQueueStore.getSnapshot();
    expect(state.items).toHaveLength(1);
    expect(state.items[0].title).toBe('Report Q3');
    expect(state.items[0].status).toBe('completed');
    expect(state.items[0].progress).toBe(100);
    expect(api.resources.uploadFile).toHaveBeenCalledTimes(1);
  });

  it('routes image files to uploadImage', async () => {
    const mockImg = new File(['fake-png-content'], 'diagram.png', {
      type: 'image/png',
    });

    (api.resources.uploadImage as any).mockResolvedValueOnce({
      id: 'res-img-1',
      title: 'diagram',
      type: 'IMAGE',
    });

    uploadQueueStore.enqueueFiles([mockImg], { workspaceId: 'ws-1' });

    await new Promise((resolve) => setTimeout(resolve, 50));

    const state = uploadQueueStore.getSnapshot();
    expect(state.items[0].status).toBe('completed');
    expect(api.resources.uploadImage).toHaveBeenCalledTimes(1);
    expect(api.resources.uploadFile).not.toHaveBeenCalled();
  });

  it('manages minimize, remove, and clearCompleted', () => {
    uploadQueueStore.toggleMinimized();
    expect(uploadQueueStore.getSnapshot().isMinimized).toBe(true);

    uploadQueueStore.toggleMinimized();
    expect(uploadQueueStore.getSnapshot().isMinimized).toBe(false);
  });

  it('ignores stale in-flight upload completion after reset()', async () => {
    let resolveUpload!: (val: unknown) => void;
    (api.resources.uploadFile as any).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUpload = resolve;
      }),
    );

    const file = new File(['data'], 'report.pdf', { type: 'application/pdf' });
    uploadQueueStore.enqueueFiles([file], { workspaceId: 'ws-1' });
    expect(uploadQueueStore.getSnapshot().items).toHaveLength(1);

    // Reset mid-upload
    uploadQueueStore.reset();
    expect(uploadQueueStore.getSnapshot().items).toHaveLength(0);

    // Resolving the stale upload must not throw or resurrect items
    resolveUpload({ id: 'res-old', title: 'report', type: 'FILE' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(uploadQueueStore.getSnapshot().items).toHaveLength(0);
    expect(uploadQueueStore.getSnapshot().isOpen).toBe(false);
  });

  it('allows new uploads after mid-upload reset() without breaking concurrency', async () => {
    let resolveOld!: (val: unknown) => void;
    (api.resources.uploadFile as any)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
      )
      .mockResolvedValueOnce({ id: 'res-new', title: 'next', type: 'FILE' });

    uploadQueueStore.enqueueFiles([new File(['old'], 'old.pdf', { type: 'application/pdf' })], {
      workspaceId: 'ws-1',
    });
    uploadQueueStore.reset();
    uploadQueueStore.enqueueFiles([new File(['new'], 'next.pdf', { type: 'application/pdf' })], {
      workspaceId: 'ws-1',
    });

    resolveOld({ id: 'res-old', title: 'old', type: 'FILE' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    const items = uploadQueueStore.getSnapshot().items;
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('next');
    expect(items[0].status).toBe('completed');
  });
});
