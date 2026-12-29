import { config } from 'dotenv';
import { resolve } from 'path';
import { z } from 'zod';

// Load from root .env if present
config({ path: resolve(process.cwd(), '../../.env') });
config();

const DEV_SESSION_SECRET_FALLBACK = 'development-session-secret-at-least-16-chars';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(4000),
    HOST: z.string().default('0.0.0.0'),
    TRUST_PROXY: z.string().optional(),
    CORS_ORIGIN: z.string().default('http://localhost:3000'),
    LANDING_ORIGIN: z.string().default('https://usemind.space,https://www.usemind.space'),
    VISITS_FLUSH_INTERVAL_MS: z.coerce.number().int().min(10_000).max(3_600_000).default(300_000),
    VISITS_CACHE_TTL_SECONDS: z.coerce.number().int().min(10).max(3_600).default(300),
    DATABASE_URL: z.string().optional(),
    DIRECT_URL: z.string().optional(),
    REDIS_URL: z.string().optional(),
    SESSION_SECRET: z.string().min(16).default(DEV_SESSION_SECRET_FALLBACK),
    BETTER_AUTH_SECRET: z.string().optional(),
    BETTER_AUTH_URL: z.string().default('http://localhost:4000'),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    S3_ENDPOINT: z.string().optional(),
    S3_REGION: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),

    // Admin Control Plane (email/username + password only, no Google OAuth)
    ADMIN_ORIGIN: z.string().default('http://localhost:4040'),
    ADMIN_BETTER_AUTH_SECRET: z.string().min(32).optional(),
    ADMIN_MFA_REQUIRED: z
      .enum(['true', 'false'])
      .optional()
      .transform((val) => (val === undefined ? undefined : val === 'true')),
    ADMIN_STEP_UP_WINDOW_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
    ADMIN_SESSION_MAX_AGE_SECONDS: z.coerce.number().int().min(900).max(86400).default(28800),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (data.SESSION_SECRET === DEV_SESSION_SECRET_FALLBACK || data.SESSION_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SESSION_SECRET'],
          message: 'Production SESSION_SECRET must be explicitly set and at least 32 characters long.',
        });
      }
      if (data.BETTER_AUTH_SECRET && data.BETTER_AUTH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['BETTER_AUTH_SECRET'],
          message: 'Production BETTER_AUTH_SECRET must be at least 32 characters long.',
        });
      }
      if (!data.ADMIN_BETTER_AUTH_SECRET || data.ADMIN_BETTER_AUTH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_BETTER_AUTH_SECRET'],
          message:
            'Production requires a dedicated ADMIN_BETTER_AUTH_SECRET at least 32 characters long.',
        });
      }
      const effectiveAppSecret = data.BETTER_AUTH_SECRET || data.SESSION_SECRET;
      if (data.ADMIN_BETTER_AUTH_SECRET && data.ADMIN_BETTER_AUTH_SECRET === effectiveAppSecret) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_BETTER_AUTH_SECRET'],
          message:
            'Production ADMIN_BETTER_AUTH_SECRET must differ from BETTER_AUTH_SECRET / SESSION_SECRET.',
        });
      }
      if (data.TRUST_PROXY !== undefined) {
        const trimmedProxy = data.TRUST_PROXY.trim();
        const lowerProxy = trimmedProxy.toLowerCase();
        if (lowerProxy === 'true' || /^\d+$/.test(trimmedProxy)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['TRUST_PROXY'],
            message:
              'Production TRUST_PROXY must be false or an explicit comma-separated IP/CIDR allowlist (not true or a hop count).',
          });
        }
      }
    }
  })
  .transform((data) => ({
    ...data,
    // MFA strictly required in production by default; opt-in (false) in dev/test
    ADMIN_MFA_REQUIRED: data.ADMIN_MFA_REQUIRED ?? data.NODE_ENV === 'production',
  }));

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
