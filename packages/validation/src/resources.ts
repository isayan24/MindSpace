import { z } from 'zod';
import { ResourceType } from '@mindspace/shared';

const httpUrlSchema = (message: string) =>
  z
    .string()
    .url(message)
    .refine(
      (value) => {
        try {
          const protocol = new URL(value).protocol;
          return protocol === 'http:' || protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'URL must use http or https protocol' },
    );

export const SaveUrlSchema = z.object({
  type: z.literal(ResourceType.URL).default(ResourceType.URL),
  url: httpUrlSchema('Must be a valid URL'),
  title: z.string().trim().max(255).optional(),
  description: z.string().max(1000).optional(),
  workspaceId: z.string().uuid().nullable().optional(),
  parentNodeId: z.string().uuid().nullable().optional(),
});

export type SaveUrlInput = z.infer<typeof SaveUrlSchema>;

export const MAX_NOTE_CONTENT_LENGTH = 2 * 1024 * 1024; // 2 MB text payload guard

export const SaveTextSchema = z.object({
  type: z.literal(ResourceType.TEXT).default(ResourceType.TEXT),
  title: z.string().trim().min(1, 'Title is required').max(255),
  content: z
    .string()
    .min(1, 'Content is required')
    .max(MAX_NOTE_CONTENT_LENGTH, 'Note content exceeds the 2 MB limit'),
  description: z.string().max(2000).nullable().optional(),
  workspaceId: z.string().uuid().nullable().optional(),
  parentNodeId: z.string().uuid().nullable().optional(),
});

export type SaveTextInput = z.infer<typeof SaveTextSchema>;

export const SaveImageSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(255),
  description: z.string().max(2000).optional(),
  workspaceId: z.string().uuid().nullable().optional(),
  parentNodeId: z.string().uuid().nullable().optional(),
});

export type SaveImageInput = z.infer<typeof SaveImageSchema>;

export const SaveFileSchema = z.object({
  type: z.literal(ResourceType.FILE).default(ResourceType.FILE),
  title: z.string().trim().min(1, 'Title is required').max(255),
  description: z.string().max(2000).optional(),
  workspaceId: z.string().uuid().nullable().optional(),
  parentNodeId: z.string().uuid().nullable().optional(),
});

export type SaveFileInput = z.infer<typeof SaveFileSchema>;

export const SaveCanvasSchema = z.object({
  type: z.literal(ResourceType.CANVAS).default(ResourceType.CANVAS),
  title: z.string().trim().min(1, 'Title is required').max(255),
  description: z.string().max(2000).optional(),
  workspaceId: z.string().uuid().nullable().optional(),
  parentNodeId: z.string().uuid().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type SaveCanvasInput = z.infer<typeof SaveCanvasSchema>;

export const SaveScratchpadSchema = z.object({
  elements: z.array(z.unknown()).default([]),
  appState: z.record(z.string(), z.unknown()).optional().default({}),
  files: z.record(z.string(), z.unknown()).optional().default({}),
  version: z.number().int().optional().default(1),
});

export type SaveScratchpadInput = z.infer<typeof SaveScratchpadSchema>;

export const MAX_DOCUMENT_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const MoveResourceSchema = z.object({
  workspaceId: z.string().uuid('Destination workspace ID is required').nullable(),
  parentNodeId: z.string().uuid().nullable().optional(),
});

export type MoveResourceInput = z.infer<typeof MoveResourceSchema>;

export const UpdateResourceSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty').max(255).optional(),
  description: z.string().max(2000).nullable().optional(),
  content: z
    .string()
    .min(1, 'Content cannot be empty')
    .max(MAX_NOTE_CONTENT_LENGTH, 'Note content exceeds the 2 MB limit')
    .optional(),
  url: httpUrlSchema('Invalid URL format').optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type UpdateResourceInput = z.infer<typeof UpdateResourceSchema>;

export const ListResourcesQuerySchema = z.object({
  workspaceId: z
    .preprocess((val) => {
      if (val === 'null' || val === 'unorganized' || val === '' || val === null) return null;
      if (val === undefined) return undefined;
      return val;
    }, z.string().uuid().nullable().optional()),
  parentNodeId: z
    .preprocess((val) => {
      if (val === 'null' || val === 'root' || val === '' || val === null) return null;
      if (val === undefined) return undefined;
      return val;
    }, z.string().uuid().nullable().optional()),
});

export type ListResourcesQueryInput = z.infer<typeof ListResourcesQuerySchema>;

export const ReorderResourceSchema = z.object({
  sortOrder: z.number().finite().min(-99_999_999).max(99_999_999),
  rebalance: z
    .array(
      z.object({
        id: z.string().uuid(),
        sortOrder: z.number().finite().min(-99_999_999).max(99_999_999),
      }),
    )
    .max(500)
    .optional(),
});

export type ReorderResourceInput = z.infer<typeof ReorderResourceSchema>;
