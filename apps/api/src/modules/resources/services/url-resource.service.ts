import { prisma } from '@mindspace/db';
import type { SaveUrlInput } from '@mindspace/validation';
import { normalizeUrl, scrapeMetadata } from '../metadata.js';
import { validateSaveLocation } from './location-validator.js';
import * as repo from '../resources.repository.js';

export async function saveUrlResource(userId: string, input: SaveUrlInput) {
  const { resolvedWorkspaceId, resolvedParentNodeId } = await validateSaveLocation(
    userId,
    input.workspaceId,
    input.parentNodeId,
  );

  // Normalize URL
  const { normalizedUrl, domain } = normalizeUrl(input.url);

  // Scrape metadata with safe fallbacks
  const meta = await scrapeMetadata(normalizedUrl, domain);

  const title = input.title?.trim() || meta.title || domain;
  const description = input.description?.trim() || meta.description || null;

  const resource = await repo.createResourceRecord({
    userId,
    workspaceId: resolvedWorkspaceId,
    parentNodeId: resolvedParentNodeId,
    type: 'URL',
    title,
    description,
    url: normalizedUrl,
    domain,
    metadata: {
      ogImage: meta.imageUrl,
      favicon: meta.favicon,
      siteName: meta.siteName,
      canonicalUrl: meta.canonicalUrl,
    },
  });

  await prisma.annotation.updateMany({
    where: {
      userId,
      url: normalizedUrl,
      resourceId: null,
    },
    data: {
      resourceId: resource.id,
    },
  });

  return resource;
}
