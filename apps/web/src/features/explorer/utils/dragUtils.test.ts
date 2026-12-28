import { describe, it, expect, vi } from 'vitest';
import {
  MINDSPACE_BATCH_MIME,
  encodeBatchDragData,
  decodeBatchDragData,
  setBatchDragGhost,
  type BatchDragPayload,
} from './dragUtils';

describe('dragUtils', () => {
  describe('encodeBatchDragData', () => {
    it('sets MINDSPACE_BATCH_MIME, application/json, and text/plain with move effect', () => {
      const dataStore: Record<string, string> = {};
      const mockDataTransfer = {
        setData: vi.fn((format: string, data: string) => {
          dataStore[format] = data;
        }),
        effectAllowed: '',
      } as unknown as DataTransfer;

      const mockEvent = {
        dataTransfer: mockDataTransfer,
      } as unknown as DragEvent;

      const payload: BatchDragPayload = {
        resourceIds: ['res-1', 'res-2'],
        folderIds: ['fld-1'],
        sourceWorkspaceId: 'ws-1',
        sourceParentNodeId: 'node-root',
      };

      encodeBatchDragData(mockEvent, payload);

      expect(mockDataTransfer.setData).toHaveBeenCalledWith(
        MINDSPACE_BATCH_MIME,
        JSON.stringify(payload)
      );
      expect(mockDataTransfer.setData).toHaveBeenCalledWith(
        'application/json',
        JSON.stringify(payload)
      );
      expect(mockDataTransfer.setData).toHaveBeenCalledWith(
        'text/plain',
        'res-1,res-2,fld-1'
      );
      expect(mockDataTransfer.effectAllowed).toBe('move');
    });

    it('gracefully does nothing when dataTransfer is null', () => {
      const mockEvent = { dataTransfer: null } as unknown as DragEvent;
      expect(() =>
        encodeBatchDragData(mockEvent, { resourceIds: ['1'], folderIds: [] })
      ).not.toThrow();
    });
  });

  describe('decodeBatchDragData', () => {
    it('decodes primary MINDSPACE_BATCH_MIME payload', () => {
      const payload: BatchDragPayload = {
        resourceIds: ['res-10', 'res-20'],
        folderIds: ['fld-5'],
        sourceWorkspaceId: 'ws-test',
        sourceParentNodeId: null,
      };

      const mockDataTransfer = {
        getData: vi.fn((format: string) => {
          if (format === MINDSPACE_BATCH_MIME) {
            return JSON.stringify(payload);
          }
          return '';
        }),
      } as unknown as DataTransfer;

      const mockEvent = { dataTransfer: mockDataTransfer } as unknown as DragEvent;
      const result = decodeBatchDragData(mockEvent);

      expect(result).toEqual({
        resourceIds: ['res-10', 'res-20'],
        folderIds: ['fld-5'],
        sourceWorkspaceId: 'ws-test',
        sourceParentNodeId: null,
      });
    });

    it('falls back to application/json when MINDSPACE_BATCH_MIME is missing', () => {
      const payload = {
        resourceIds: ['res-fallback'],
        folderIds: [],
        sourceWorkspaceId: 'ws-alt',
      };

      const mockDataTransfer = {
        getData: vi.fn((format: string) => {
          if (format === 'application/json') {
            return JSON.stringify(payload);
          }
          return '';
        }),
      } as unknown as DataTransfer;

      const mockEvent = { dataTransfer: mockDataTransfer } as unknown as DragEvent;
      const result = decodeBatchDragData(mockEvent);

      expect(result).toEqual({
        resourceIds: ['res-fallback'],
        folderIds: [],
        sourceWorkspaceId: 'ws-alt',
        sourceParentNodeId: null,
      });
    });

    it('falls back to single resourceId in application/json', () => {
      const mockDataTransfer = {
        getData: vi.fn((format: string) => {
          if (format === 'application/json') {
            return JSON.stringify({ resourceId: 'legacy-res-1' });
          }
          return '';
        }),
      } as unknown as DataTransfer;

      const mockEvent = { dataTransfer: mockDataTransfer } as unknown as DragEvent;
      const result = decodeBatchDragData(mockEvent);

      expect(result).toEqual({
        resourceIds: ['legacy-res-1'],
        folderIds: [],
      });
    });

    it('returns null on corrupted / malformed JSON without throwing', () => {
      const mockDataTransfer = {
        getData: vi.fn((format: string) => {
          if (format === MINDSPACE_BATCH_MIME) {
            return '{bad-json:::';
          }
          return '';
        }),
      } as unknown as DataTransfer;

      const mockEvent = { dataTransfer: mockDataTransfer } as unknown as DragEvent;
      expect(decodeBatchDragData(mockEvent)).toBeNull();
    });

    it('returns null when dataTransfer is null', () => {
      const mockEvent = { dataTransfer: null } as unknown as DragEvent;
      expect(decodeBatchDragData(mockEvent)).toBeNull();
    });
  });

  describe('setBatchDragGhost', () => {
    it('gracefully does nothing when document is undefined', () => {
      const originalDoc = (globalThis as any).document;
      delete (globalThis as any).document;

      const mockEvent = {
        dataTransfer: { setDragImage: vi.fn() },
      } as unknown as DragEvent;

      expect(() => setBatchDragGhost(mockEvent, 'Title', 2)).not.toThrow();

      if (originalDoc) {
        (globalThis as any).document = originalDoc;
      }
    });

    it('creates offscreen ghost DOM element and calls setDragImage with multi-item badge when document exists', () => {
      const mockElement = {
        style: {} as Record<string, string>,
        innerHTML: '',
        remove: vi.fn(),
      };

      const mockBody = {
        appendChild: vi.fn(),
      };

      (globalThis as any).document = {
        createElement: vi.fn(() => mockElement),
        body: mockBody,
      };
      (globalThis as any).requestAnimationFrame = vi.fn((cb: () => void) => cb());

      const mockSetDragImage = vi.fn();
      const mockDataTransfer = {
        setDragImage: mockSetDragImage,
      } as unknown as DataTransfer;

      const mockEvent = { dataTransfer: mockDataTransfer } as unknown as DragEvent;

      setBatchDragGhost(mockEvent, 'My Document & Notes', 3, 'Inspiration');

      expect(mockSetDragImage).toHaveBeenCalledWith(mockElement, 20, 20);
      expect(mockBody.appendChild).toHaveBeenCalledWith(mockElement);
      expect(mockElement.innerHTML).toContain('My Document &amp; Notes');
      expect(mockElement.innerHTML).toContain('3 items');
      expect(mockElement.innerHTML).toContain('Inspiration');
      expect(mockElement.remove).toHaveBeenCalled();

      delete (globalThis as any).document;
      delete (globalThis as any).requestAnimationFrame;
    });

    it('does not display count badge for single-item drag (count = 1)', () => {
      const mockElement = {
        style: {} as Record<string, string>,
        innerHTML: '',
        remove: vi.fn(),
      };

      (globalThis as any).document = {
        createElement: vi.fn(() => mockElement),
        body: { appendChild: vi.fn() },
      };
      (globalThis as any).requestAnimationFrame = vi.fn((cb: () => void) => cb());

      const mockSetDragImage = vi.fn();
      const mockDataTransfer = {
        setDragImage: mockSetDragImage,
      } as unknown as DataTransfer;

      const mockEvent = { dataTransfer: mockDataTransfer } as unknown as DragEvent;

      setBatchDragGhost(mockEvent, 'Single Note', 1);

      expect(mockSetDragImage).toHaveBeenCalledTimes(1);
      expect(mockElement.innerHTML).not.toContain('1 items');
      expect(mockElement.innerHTML).not.toContain('border-radius: 9999px');

      delete (globalThis as any).document;
      delete (globalThis as any).requestAnimationFrame;
    });
  });
});
