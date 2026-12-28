import { z } from 'zod';
import { NodeType, FOLDER_COLOR_IDS, FOLDER_ICON_IDS } from '@mindspace/shared';

export const CreateNodeSchema = z.object({
  name: z.string().trim().min(1, 'Container name is required').max(100),
  nodeType: z.enum([NodeType.MANUAL, NodeType.SOURCE_GROUP]).default(NodeType.MANUAL),
  parentNodeId: z.string().uuid().nullable().optional(),
  icon: z.enum(FOLDER_ICON_IDS).nullable().optional(),
  color: z.enum(FOLDER_COLOR_IDS).nullable().optional(),
});

export type CreateNodeInput = z.infer<typeof CreateNodeSchema>;

export const UpdateNodeSchema = z
  .object({
    name: z.string().trim().min(1, 'Container name is required').max(100).optional(),
    icon: z.enum(FOLDER_ICON_IDS).nullable().optional(),
    color: z.enum(FOLDER_COLOR_IDS).nullable().optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.icon !== undefined || data.color !== undefined,
    { message: 'At least one field must be provided' },
  );

export type UpdateNodeInput = z.infer<typeof UpdateNodeSchema>;

export const MoveNodeSchema = z.object({
  workspaceId: z.string().uuid().optional(),
  parentNodeId: z.string().uuid().nullable(),
});

export type MoveNodeInput = z.infer<typeof MoveNodeSchema>;

export const ReorderNodeSchema = z.object({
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

export type ReorderNodeInput = z.infer<typeof ReorderNodeSchema>;

export const CreateNodeWithResourcesSchema = z.object({
  name: z.string().trim().min(1, 'Container name is required').max(100),
  nodeType: z.enum([NodeType.MANUAL, NodeType.SOURCE_GROUP]).default(NodeType.MANUAL),
  parentNodeId: z.string().uuid().nullable().optional(),
  resourceIds: z.array(z.string().uuid()).min(1, 'At least one resource ID is required').max(500),
});

export type CreateNodeWithResourcesInput = z.infer<typeof CreateNodeWithResourcesSchema>;

