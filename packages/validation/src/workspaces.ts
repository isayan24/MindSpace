import { z } from 'zod';
import { FOLDER_COLOR_IDS, FOLDER_ICON_IDS } from '@mindspace/shared';

export const FolderIconSchema = z.enum(FOLDER_ICON_IDS);
export const FolderColorSchema = z.enum(FOLDER_COLOR_IDS);

export const CreateWorkspaceSchema = z.object({
  name: z.string().trim().min(1, 'Workspace name is required').max(100),
  icon: FolderIconSchema.nullable().optional(),
  color: FolderColorSchema.nullable().optional(),
});

export type CreateWorkspaceInput = z.infer<typeof CreateWorkspaceSchema>;

export const UpdateWorkspaceSchema = z
  .object({
    name: z.string().trim().min(1, 'Workspace name is required').max(100).optional(),
    icon: FolderIconSchema.nullable().optional(),
    color: FolderColorSchema.nullable().optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.icon !== undefined || data.color !== undefined,
    { message: 'At least one field must be provided' },
  );

export type UpdateWorkspaceInput = z.infer<typeof UpdateWorkspaceSchema>;
