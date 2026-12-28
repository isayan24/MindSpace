import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Readable } from 'node:stream';
import { env } from '../../config/env.js';
import { AppError } from '../errors/app-error.js';

let cachedClient: S3Client | null = null;

export function getS3Client(): S3Client {
  if (cachedClient) return cachedClient;

  if (!env.S3_ENDPOINT || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    throw new AppError(
      'Object storage (Backblaze B2 / S3) is not properly configured in environment variables.',
      500,
      'STORAGE_NOT_CONFIGURED',
    );
  }

  cachedClient = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION || 'eu-central-003',
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  });

  return cachedClient;
}

export function getBucketName(): string {
  if (!env.S3_BUCKET) {
    throw new AppError('S3_BUCKET is not configured.', 500, 'STORAGE_NOT_CONFIGURED');
  }
  return env.S3_BUCKET;
}

export interface UploadObjectOptions {
  key: string;
  body: Buffer | Uint8Array | Readable;
  contentType: string;
  contentLength?: number;
}

export async function uploadObject({
  key,
  body,
  contentType,
  contentLength,
}: UploadObjectOptions): Promise<void> {
  const client = getS3Client();
  const bucket = getBucketName();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      ContentLength: contentLength,
    }),
  );
}

export interface GetObjectResult {
  stream: Readable;
  contentType?: string;
  contentLength?: number;
}

export async function getObjectStream(key: string): Promise<GetObjectResult> {
  const client = getS3Client();
  const bucket = getBucketName();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  if (!response.Body) {
    throw new AppError('File not found in storage.', 404, 'STORAGE_OBJECT_NOT_FOUND');
  }

  return {
    stream: response.Body as unknown as Readable,
    contentType: response.ContentType,
    contentLength: response.ContentLength,
  };
}

export async function getSignedDownloadUrl(key: string, expiresIn = 3600 * 24): Promise<string> {
  const client = getS3Client();
  const bucket = getBucketName();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
    { expiresIn },
  );
}

export async function getSignedUploadUrl(
  key: string,
  contentType: string,
  expiresIn = 900,
  contentLength?: number,
): Promise<string> {
  const client = getS3Client();
  const bucket = getBucketName();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
    ...(contentLength !== undefined ? { ContentLength: contentLength } : {}),
  });
  return getSignedUrl(client, command, {
    expiresIn,
    ...(contentLength !== undefined
      ? { signableHeaders: new Set(['content-length']) }
      : {}),
  });
}

export interface HeadObjectResult {
  contentLength?: number;
  contentType?: string;
}

export async function headObject(key: string): Promise<HeadObjectResult | null> {
  const client = getS3Client();
  const bucket = getBucketName();
  try {
    const response = await client.send(
      new HeadObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
    return {
      contentLength: response.ContentLength,
      contentType: response.ContentType,
    };
  } catch (err: unknown) {
    const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    if (status === 404) return null;
    throw err;
  }
}

export async function deleteObject(key: string): Promise<void> {
  const client = getS3Client();
  const bucket = getBucketName();
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key,
      }),
    );
  } catch (err) {
    console.error(`Failed to delete S3 object ${key}:`, err);
  }
}
