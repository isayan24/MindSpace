import { useCallback } from 'react';
import { apiClient } from '../../../lib/repository/http-repository';
import { resolveMediaUrl } from '../../../lib/media';
import { dataUrlToFile, toCanonicalMediaUrl } from '../utils/scratchpadMediaUtils';

export interface PersistedMediaUrls {
  canonicalUrl: string;
  displayUrl: string;
}

export interface OptimisticImageResult {
  fileId: string;
  dataUrl: string;
  mimeType: string;
  permanentUrlPromise: Promise<PersistedMediaUrls | null>;
}

export function useScratchpadMedia(_workspaceId?: string) {
  /**
   * Processes a local image file as a canvas-internal media object (never polluting
   * Workspace Explorer `RESOURCES & SAVES`):
   * 1. Returns a 0ms in-memory `blob:` URL for instant 60fps rendering in Excalidraw.
   * 2. Asynchronously saves the binary to disk/S3 via `objects` and resolves to the
   *    canonical `saveme-media://<objectId>` URI + runtime display URL.
   */
  const processImageFile = useCallback(
    async (
      file: File,
      onPersisted?: (urls: PersistedMediaUrls) => void,
      explicitFileId?: string
    ): Promise<OptimisticImageResult> => {
      const fileId =
        explicitFileId || `img_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const optimisticBlobUrl = URL.createObjectURL(file);

      const permanentUrlPromise = (async (): Promise<PersistedMediaUrls | null> => {
        try {
          let canonicalUrl: string | null = null;

          if (typeof window !== 'undefined' && window.mindSpaceDesktop?.media?.saveObject) {
            const buffer = await file.arrayBuffer();
            const res = await window.mindSpaceDesktop.media.saveObject({
              buffer,
              filename: file.name || `image_${Date.now()}.png`,
              mimeType: file.type || 'image/png',
            });
            canonicalUrl = res?.url || (res?.objectId ? `saveme-media://${res.objectId}` : null);
          } else {
            const formData = new FormData();
            formData.append('file', file);
            const res = await apiClient
              .post('media/objects', {
                body: formData,
                timeout: 180000,
              })
              .json<{ data?: { objectId?: string; url?: string } }>();
            const rawUrl =
              res?.data?.url ||
              (res?.data?.objectId ? `saveme-media://${res.data.objectId}` : null);
            canonicalUrl = rawUrl ? toCanonicalMediaUrl(rawUrl) : null;
          }

          if (!canonicalUrl) return null;

          const displayUrl = resolveMediaUrl({ url: canonicalUrl }) || canonicalUrl;
          const result: PersistedMediaUrls = { canonicalUrl, displayUrl };

          if (onPersisted) {
            onPersisted(result);
          }
          return result;
        } catch (err) {
          console.warn(
            '[useScratchpadMedia] Background media object persistence failed (retaining optimistic blob):',
            err
          );
          return null;
        }
      })();

      return {
        fileId,
        dataUrl: optimisticBlobUrl,
        mimeType: file.type || 'image/png',
        permanentUrlPromise,
      };
    },
    []
  );

  /**
   * Converts a raw base64 `data:image/...` DataURL into a canvas-internal media object.
   */
  const processBase64DataUrl = useCallback(
    async (
      dataUrl: string,
      filename = `pasted_${Date.now()}.png`,
      onPersisted?: (urls: PersistedMediaUrls) => void,
      explicitFileId?: string
    ): Promise<OptimisticImageResult | null> => {
      const file = dataUrlToFile(dataUrl, filename);
      if (!file) {
        console.error('[useScratchpadMedia] Invalid base64 image dataURL');
        return null;
      }
      return processImageFile(file, onPersisted, explicitFileId);
    },
    [processImageFile]
  );

  return {
    processImageFile,
    processBase64DataUrl,
  };
}
