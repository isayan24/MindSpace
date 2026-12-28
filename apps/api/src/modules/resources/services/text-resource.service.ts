import type { SaveTextInput } from '@mindspace/validation';
import { validateSaveLocation } from './location-validator.js';
import * as repo from '../resources.repository.js';

export async function saveTextResource(userId: string, input: SaveTextInput) {
  const { resolvedWorkspaceId, resolvedParentNodeId } = await validateSaveLocation(
    userId,
    input.workspaceId,
    input.parentNodeId,
  );

  const title = input.title.trim();
  const content = input.content.trim();
  const description = input.description?.trim() || null;

  return repo.createResourceRecord({
    userId,
    workspaceId: resolvedWorkspaceId,
    parentNodeId: resolvedParentNodeId,
    type: 'TEXT',
    title,
    description,
    textContent: content,
  });
}
