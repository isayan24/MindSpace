import { z } from 'zod';

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string(),
  uptime: z.number(),
  service: z.string(),
});

export type HealthResponse = z.infer<typeof HealthResponseSchema>;
