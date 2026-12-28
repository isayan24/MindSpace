import { z } from 'zod';
import { adminPaginationQuerySchema } from './users.js';

export const adminAuditListQuerySchema = adminPaginationQuerySchema.extend({
  actorId: z.string().uuid().optional(),
  action: z.string().trim().max(100).optional(),
  targetType: z.enum(['user', 'session', 'system', 'storage', 'sync', 'setting']).optional(),
  targetId: z.string().trim().max(128).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
