import { z } from 'zod';
import { ADMIN_ROLES, USER_RESTRICTIONS } from '@mindspace/shared';

export const adminReasonSchema = z.string().trim().min(5, 'Reason must be at least 5 characters').max(500);

export const adminPaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const adminUsersListQuerySchema = adminPaginationQuerySchema.extend({
  search: z.string().trim().max(200).optional(),
  role: z.enum(ADMIN_ROLES).optional(),
  banned: z.enum(['true', 'false']).optional(),
  restricted: z.enum(['true', 'false']).optional(),
  verified: z.enum(['true', 'false']).optional(),
  sortBy: z.enum(['createdAt', 'lastActiveAt', 'email', 'name']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const adminBanUserSchema = z.object({
  reason: adminReasonSchema,
  expiresAt: z
    .string()
    .datetime()
    .refine((val) => new Date(val).getTime() > Date.now(), {
      message: 'Ban expiration must be in the future',
    })
    .nullable()
    .optional(),
});

export const adminUnbanUserSchema = z.object({
  reason: adminReasonSchema,
});

export const adminRestrictUserSchema = z.object({
  restrictions: z.array(z.enum(USER_RESTRICTIONS)).max(USER_RESTRICTIONS.length),
  reason: adminReasonSchema,
});

export const adminUpdateQuotaSchema = z.object({
  storageQuotaBytes: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER)
    .nullable()
    .optional(),
  workspaceLimit: z.number().int().nonnegative().max(2_147_483_647).nullable().optional(),
  reason: adminReasonSchema,
});

export const adminUpdateRoleSchema = z.object({
  role: z.enum(ADMIN_ROLES),
  reason: adminReasonSchema,
});
