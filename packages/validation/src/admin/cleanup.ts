import { z } from 'zod';
import { adminReasonSchema } from './users.js';

export const adminCleanupRequestSchema = z.object({
  dryRun: z.boolean().default(true),
  olderThanDays: z.number().int().min(7).max(365).default(30),
  reason: adminReasonSchema,
});
