import { z } from 'zod';
import { MAX_DOCUMENT_SIZE_BYTES } from '@mindspace/validation';

export type SyncEntityType = 'workspace' | 'node' | 'resource' | 'annotation' | 'scratchpad';
export type SyncOperationType = 'CREATE' | 'UPDATE' | 'MOVE' | 'REORDER' | 'DELETE' | 'UPSERT';

export const SyncOperationInputSchema = z.object({
  opId: z.string().min(1).max(200),
  entityType: z.enum(['workspace', 'node', 'resource', 'annotation', 'scratchpad']),
  entityId: z.string().min(1).max(200),
  operation: z.enum(['CREATE', 'UPDATE', 'MOVE', 'REORDER', 'DELETE', 'UPSERT']),
  payload: z.record(z.any()).default({}),
  clientTimestamp: z.number().finite().optional(),
});

export const SyncBatchBodySchema = z.object({
  operations: z.array(SyncOperationInputSchema).max(200),
});

export const SyncPullQuerySchema = z.object({
  cursor: z.string().max(256).optional(),
});

export const PresignedUploadBodySchema = z.object({
  objectId: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid object ID format'),
  originalFilename: z.string().min(1).max(512),
  mimeType: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[\w.+-]+\/[\w.+-]+(?:;[ \t]*[\w.=+-]+)*$/, 'Invalid MIME type format'),
  sizeBytes: z.number().int().nonnegative().max(MAX_DOCUMENT_SIZE_BYTES),
  checksum: z.string().max(256).nullable().optional(),
});

export interface SyncOperationInput {
  opId: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperationType;
  payload: Record<string, any>;
  clientTimestamp?: number;
}

export interface SyncBatchBody {
  operations: SyncOperationInput[];
}

export interface SyncOperationResult {
  opId: string;
  status: 'APPLIED' | 'APPLIED_WITH_FALLBACK' | 'SKIPPED' | 'FAILED';
  error?: string;
  serverTimestamp: number;
}

export interface SyncBatchResponse {
  data: {
    processed: SyncOperationResult[];
  };
}

export interface SyncPullQuery {
  cursor?: string;
}

export interface SyncPullResponse {
  data: {
    nextCursor: string;
    hasMore?: boolean;
    workspaces: {
      upserted: any[];
      deletedIds: string[];
    };
    nodes: {
      upserted: any[];
      deletedIds: string[];
    };
    resources: {
      upserted: any[];
      deletedIds: string[];
    };
    annotations: {
      upserted: any[];
      deletedIds: string[];
    };
    scratchpads: {
      upserted: any[];
      deletedIds: string[];
    };
  };
}

export interface PresignedUploadBody {
  objectId: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksum?: string | null;
}

export interface PresignedUploadResponse {
  data: {
    uploadUrl: string;
    objectKey: string;
    bucket: string;
    objectId: string;
  };
}
