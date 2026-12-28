import { z } from 'zod';

export const BatchMoveSchema = z
  .object({
    resourceIds: z.array(z.string().uuid()).max(500).default([]),
    folderIds: z.array(z.string().uuid()).max(500).default([]),
    target: z.object({
      workspaceId: z.string().uuid().nullable(),
      parentNodeId: z.string().uuid().nullable().optional().default(null),
    }),
  })
  .refine((data) => data.resourceIds.length > 0 || data.folderIds.length > 0, {
    message: 'At least one resource or folder must be selected',
  });

export type BatchMoveInput = z.infer<typeof BatchMoveSchema>;

export const BatchDeleteSchema = z
  .object({
    resourceIds: z.array(z.string().uuid()).max(500).default([]),
    folderIds: z.array(z.string().uuid()).max(500).default([]),
  })
  .refine((data) => data.resourceIds.length > 0 || data.folderIds.length > 0, {
    message: 'At least one resource or folder must be selected',
  });

export type BatchDeleteInput = z.infer<typeof BatchDeleteSchema>;
