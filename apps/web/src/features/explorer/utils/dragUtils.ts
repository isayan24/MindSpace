import React from 'react';

export const MINDSPACE_BATCH_MIME = 'application/mindspace-batch';

/**
 * Returns true when the drag originates from external OS files (not an internal
 * MindSpace batch/resource drag). Internal card drop targets must let these
 * bubble to the explorer's upload drop zone.
 */
export function isExternalFileDrag(event: React.DragEvent | DragEvent): boolean {
  const types = event.dataTransfer?.types;
  if (!types) return false;
  return types.includes('Files') && !types.includes(MINDSPACE_BATCH_MIME);
}

/**
 * Returns true when the drag carries an internal MindSpace batch payload.
 */
export function isInternalBatchDrag(event: React.DragEvent | DragEvent): boolean {
  const types = event.dataTransfer?.types;
  if (!types) return false;
  return types.includes(MINDSPACE_BATCH_MIME) || types.includes('application/json');
}

export interface BatchDragPayload {
  resourceIds: string[];
  folderIds: string[];
  sourceWorkspaceId?: string | null;
  sourceParentNodeId?: string | null;
}

/**
 * Encodes batch drag payload into dataTransfer with multi-MIME fallback.
 */
export function encodeBatchDragData(
  event: React.DragEvent | DragEvent,
  payload: BatchDragPayload
): void {
  if (!event.dataTransfer) return;

  const serialized = JSON.stringify(payload);
  event.dataTransfer.setData(MINDSPACE_BATCH_MIME, serialized);
  event.dataTransfer.setData('application/json', serialized);
  event.dataTransfer.setData(
    'text/plain',
    [...payload.resourceIds, ...payload.folderIds].join(',')
  );
  event.dataTransfer.effectAllowed = 'move';
}

/**
 * Decodes batch drag payload from dataTransfer.
 */
export function decodeBatchDragData(
  event: React.DragEvent | DragEvent
): BatchDragPayload | null {
  if (!event.dataTransfer) return null;

  try {
    const rawBatch = event.dataTransfer.getData(MINDSPACE_BATCH_MIME);
    if (rawBatch) {
      const parsed = JSON.parse(rawBatch);
      return {
        resourceIds: Array.isArray(parsed.resourceIds) ? parsed.resourceIds : [],
        folderIds: Array.isArray(parsed.folderIds) ? parsed.folderIds : [],
        sourceWorkspaceId: parsed.sourceWorkspaceId ?? null,
        sourceParentNodeId: parsed.sourceParentNodeId ?? null,
      };
    }

    // Fallback: check application/json
    const rawJson = event.dataTransfer.getData('application/json');
    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      if (parsed.resourceIds || parsed.folderIds) {
        return {
          resourceIds: Array.isArray(parsed.resourceIds) ? parsed.resourceIds : [],
          folderIds: Array.isArray(parsed.folderIds) ? parsed.folderIds : [],
          sourceWorkspaceId: parsed.sourceWorkspaceId ?? null,
          sourceParentNodeId: parsed.sourceParentNodeId ?? null,
        };
      }
      if (parsed.resourceId) {
        return {
          resourceIds: [parsed.resourceId],
          folderIds: [],
        };
      }
    }
  } catch {
    // Malformed dataTransfer payload
  }

  return null;
}

/**
 * Synthesizes a desktop-native hardware-accelerated drag ghost with a dual-layer
 * tilted card stack and dynamic count badge for multi-item drags.
 */
export function setBatchDragGhost(
  event: React.DragEvent | DragEvent,
  title: string,
  count: number,
  subtitle?: string
): void {
  if (!event.dataTransfer || typeof document === 'undefined') return;

  const ghost = document.createElement('div');
  ghost.style.position = 'fixed';
  ghost.style.top = '-9999px';
  ghost.style.left = '-9999px';
  ghost.style.pointerEvents = 'none';
  ghost.style.zIndex = '999999';

  const isMulti = count > 1;

  ghost.innerHTML = `
    <div style="position: relative; width: 220px; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;">
      ${
        isMulti
          ? `
        <div style="position: absolute; inset: 0; transform: rotate(4deg) translate(6px, 4px); background: rgba(30, 41, 59, 0.85); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 10px; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.4);"></div>
        <div style="position: absolute; inset: 0; transform: rotate(2deg) translate(3px, 2px); background: rgba(30, 41, 59, 0.9); border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 10px; box-shadow: 0 10px 25px rgba(0, 0, 0, 0.4);"></div>
      `
          : ''
      }
      <div style="position: relative; display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #0f172a; border: 1.5px solid #06b6d4; border-radius: 10px; padding: 8px 12px; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.6);">
        <div style="min-width: 0; flex: 1;">
          <div style="font-size: 12px; font-weight: 600; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
            ${escapeHtml(title)}
          </div>
          ${
            subtitle
              ? `<div style="font-size: 10px; color: #94a3b8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(subtitle)}</div>`
              : ''
          }
        </div>
        ${
          isMulti
            ? `
          <div style="flex-shrink: 0; background: #06b6d4; color: #082f49; font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 9999px; box-shadow: 0 2px 6px rgba(6, 182, 212, 0.4);">
            ${count} items
          </div>
        `
            : ''
        }
      </div>
    </div>
  `;

  document.body.appendChild(ghost);
  event.dataTransfer.setDragImage(ghost, 20, 20);

  // Clean up off-screen DOM element on the next frame
  requestAnimationFrame(() => {
    ghost.remove();
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
