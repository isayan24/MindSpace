import crypto from 'node:crypto';
import type { SaveImageInput } from '@mindspace/validation';
import { validateSaveLocation } from './location-validator.js';
import * as repo from '../resources.repository.js';
import { uploadObject, getBucketName, deleteObject } from '../../../core/storage/s3.js';
import { BadRequestError } from '../../../core/errors/app-error.js';
import { assertStorageQuota } from '../../auth/access-enforcement.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/avif',
]);

const MAX_IMAGE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface UploadedImageFile {
  filename: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export async function saveImageResource(
  userId: string,
  file: UploadedImageFile,
  input: SaveImageInput,
  storageQuotaBytes?: bigint | null,
) {
  const { resolvedWorkspaceId, resolvedParentNodeId } = await validateSaveLocation(
    userId,
    input.workspaceId,
    input.parentNodeId,
  );

  // Validate MIME type
  if (!ALLOWED_MIME_TYPES.has(file.mimetype.toLowerCase())) {
    throw new BadRequestError(
      `Unsupported image type "${file.mimetype}". Allowed types: JPEG, PNG, WebP, GIF, SVG, AVIF.`,
      'INVALID_FILE_TYPE',
    );
  }

  // Validate file size
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new BadRequestError(
      `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds 25 MB limit.`,
      'FILE_TOO_LARGE',
    );
  }

  await assertStorageQuota(userId, file.size, storageQuotaBytes);

  // Sanitize filename and create unique S3 key
  const sanitizedFilename = file.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueKeyPrefix = `${Date.now()}-${crypto.randomUUID()}`;
  const objectKey = `users/${userId}/images/${uniqueKeyPrefix}-${sanitizedFilename}`;

  // Checksum
  const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');

  // Upload to Backblaze B2 S3 storage
  await uploadObject({
    key: objectKey,
    body: file.buffer,
    contentType: file.mimetype,
    contentLength: file.size,
  });

  // Create Object record atomically with quota counter (clean up S3 object on concurrent rejection)
  let object;
  try {
    object = await repo.createObjectRecord(
      {
        userId,
        storageProvider: 's3',
        bucket: getBucketName(),
        objectKey,
        originalFilename: file.filename,
        mimeType: file.mimetype,
        sizeBytes: BigInt(file.size),
        checksum,
      },
      storageQuotaBytes,
    );
  } catch (err) {
    await deleteObject(objectKey).catch(() => {});
    throw err;
  }

  // Create Resource record (rollback object + S3 upload on failure)
  const resourceId = crypto.randomUUID();
  const title = input.title.trim() || file.filename;

  try {
    await repo.createResourceRecord({
      id: resourceId,
      userId,
      workspaceId: resolvedWorkspaceId,
      parentNodeId: resolvedParentNodeId,
      type: 'IMAGE',
      title,
      description: input.description?.trim() || null,
      objectId: object.id,
      mimeType: file.mimetype,
      url: `/api/v1/resources/${resourceId}/file`,
      metadata: {
        originalFilename: file.filename,
        sizeBytes: file.size,
        objectKey,
      },
    });
  } catch (err) {
    await repo.deleteObjectRecord(object.id).catch(() => {});
    await deleteObject(objectKey).catch(() => {});
    throw err;
  }

  const detail = await repo.findResourceDetail(userId, resourceId);
  if (!detail) return null;

  return {
    ...detail,
    object: detail.object
      ? {
          ...detail.object,
          size: Number(detail.object.sizeBytes),
          sizeBytes: Number(detail.object.sizeBytes),
        }
      : null,
  };
}
