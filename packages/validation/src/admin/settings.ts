import { z } from 'zod';
import { adminReasonSchema } from './users.js';

export const adminSettingValueSchemas = {
  signups_enabled: z.boolean(),
  maintenance_mode: z.boolean(),
  maintenance_message: z.string().trim().max(500),
  uploads_enabled: z.boolean(),
  default_storage_quota_bytes: z.number().int().positive(),
  min_desktop_version: z.string().trim().regex(/^\d+\.\d+\.\d+$/, 'Must be valid semver (e.g. 0.0.1)'),
} as const;

export const adminUpdateSettingBodySchema = z.object({
  value: z.unknown(),
  reason: adminReasonSchema,
});
