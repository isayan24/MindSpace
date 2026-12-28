import crypto from 'node:crypto';
import path from 'node:path';
import type { SaveFileInput } from '@mindspace/validation';
import { MAX_DOCUMENT_SIZE_BYTES } from '@mindspace/validation';
import { validateSaveLocation } from './location-validator.js';
import * as repo from '../resources.repository.js';
import { uploadObject, getBucketName, deleteObject } from '../../../core/storage/s3.js';
import { BadRequestError } from '../../../core/errors/app-error.js';
import { assertStorageQuota } from '../../auth/access-enforcement.js';

export interface UploadedDocumentFile {
  filename: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export async function saveFileResource(
  userId: string,
  file: UploadedDocumentFile,
  input: SaveFileInput,
  storageQuotaBytes?: bigint | null,
) {
  const { resolvedWorkspaceId, resolvedParentNodeId } = await validateSaveLocation(
    userId,
    input.workspaceId,
    input.parentNodeId,
  );

  const mime = file.mimetype.toLowerCase();

  // Reject videos as explicitly specified
  if (mime.startsWith('video/')) {
    throw new BadRequestError(
      'Video files are not currently supported.',
      'VIDEO_NOT_SUPPORTED',
    );
  }

  // Validate file size (50 MB limit)
  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new BadRequestError(
      `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds 50 MB limit.`,
      'FILE_TOO_LARGE',
    );
  }

  await assertStorageQuota(userId, file.size, storageQuotaBytes);

  // Sanitize filename and extract extension
  const originalFilename = file.filename || 'document';
  const ext = path.extname(originalFilename).replace(/^\./, '').toLowerCase();
  const sanitizedFilename = originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const uniqueKeyPrefix = `${Date.now()}-${crypto.randomUUID()}`;
  const objectKey = `users/${userId}/files/${uniqueKeyPrefix}-${sanitizedFilename}`;

  // Checksum
  const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');

  // Upload to Backblaze B2 / S3 storage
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
        originalFilename,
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
  const title = input.title.trim() || originalFilename;

  try {
    await repo.createResourceRecord({
      id: resourceId,
      userId,
      workspaceId: resolvedWorkspaceId,
      parentNodeId: resolvedParentNodeId,
      type: 'FILE',
      title,
      description: input.description?.trim() || null,
      objectId: object.id,
      mimeType: file.mimetype,
      url: `/api/v1/resources/${resourceId}/file`,
      metadata: {
        originalFilename,
        sizeBytes: file.size,
        extension: ext,
        mimeType: file.mimetype,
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
          sizeBytes: Number(detail.object.sizeBytes),
        }
      : null,
  };
}
