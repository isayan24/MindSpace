import crypto from 'node:crypto';
import { prisma } from '@mindspace/db';
import { uploadObject, getBucketName, getObjectStream, deleteObject } from '../../core/storage/s3.js';
import { BadRequestError, NotFoundError } from '../../core/errors/index.js';
import { assertStorageQuota, createObjectWithQuota } from '../auth/access-enforcement.js';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'image/avif',
]);

const MAX_MEDIA_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB

export interface UploadedMediaFile {
  filename: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

/**
 * Uploads a standalone canvas-internal media binary to S3 and creates an Object record
 * without creating a Resource card in Workspace Explorer.
 */
export async function uploadMediaObject(
  userId: string,
  file: UploadedMediaFile,
  storageQuotaBytes?: bigint | null,
) {
  const normalizedMime = file.mimetype.toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
    throw new BadRequestError(
      `Unsupported media type "${file.mimetype}". Allowed types: JPEG, PNG, WebP, GIF, SVG, AVIF.`,
      'INVALID_FILE_TYPE',
    );
  }

  if (file.size > MAX_MEDIA_SIZE_BYTES) {
    throw new BadRequestError(
      `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds 25 MB limit.`,
      'FILE_TOO_LARGE',
    );
  }

  await assertStorageQuota(userId, file.size, storageQuotaBytes);

  const sanitizedFilename = file.filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectId = crypto.randomUUID();
  const objectKey = `users/${userId}/images/${Date.now()}-${objectId}-${sanitizedFilename}`;
  const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');

  await uploadObject({
    key: objectKey,
    body: file.buffer,
    contentType: normalizedMime,
    contentLength: file.size,
  });

  let object;
  try {
    object = await createObjectWithQuota(
      {
        id: objectId,
        userId,
        storageProvider: 's3',
        bucket: getBucketName(),
        objectKey,
        originalFilename: file.filename,
        mimeType: normalizedMime,
        sizeBytes: BigInt(file.size),
        checksum,
      },
      storageQuotaBytes,
    );
  } catch (err) {
    // Clean up orphaned S3 object if concurrent quota check rejected the DB commit
    await deleteObject(objectKey).catch(() => {});
    throw err;
  }

  return {
    id: object.id,
    objectId: object.id,
    url: `saveme-media://${object.id}`,
    mimeType: object.mimeType,
    sizeBytes: file.size,
  };
}

/**
 * Streams a standalone media object owned by the authenticated user from S3.
 */
export async function getMediaObjectStream(userId: string, objectId: string) {
  const object = await prisma.object.findFirst({
    where: { id: objectId, userId },
  });

  if (!object) {
    throw new NotFoundError('Media object not found', 'OBJECT_NOT_FOUND');
  }

  const fileData = await getObjectStream(object.objectKey);
  return {
    ...fileData,
    filename: object.originalFilename,
    mimeType: object.mimeType,
  };
}
