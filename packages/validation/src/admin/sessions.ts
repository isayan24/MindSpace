import { z } from 'zod';
import { adminPaginationQuerySchema, adminReasonSchema } from './users.js';

export const adminSessionsListQuerySchema = adminPaginationQuerySchema.extend({
  userId: z.string().uuid().optional(),
  ipAddress: z.string().trim().max(100).optional(),
  expiringSoon: z.enum(['true', 'false']).optional(),
});

export const adminRevokeSessionSchema = z.object({
  reason: adminReasonSchema,
});
