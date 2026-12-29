import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { admin } from 'better-auth/plugins/admin';
import { userAc } from 'better-auth/plugins/admin/access';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { username } from 'better-auth/plugins/username';
import { prisma } from '@mindspace/db';
import { env } from '../config/env.js';
import { createBoundedRateLimiter } from '../core/rate-limit/rate-limiter.js';
import { parseOriginList } from '../plugins/cors.js';

/**
 * Dedicated Better Auth instance for the MindSpace Admin Control Plane.
 *
 * Security invariants:
 * - NO socialProviders (zero Google OAuth on admin).
 * - Email/username + password ONLY.
 * - Public signup disabled (`disableSignUp: true`). Operators must be bootstrapped/promoted.
 * - Isolated cookie prefix (`mindspace_admin`) — never accepted by regular app routes or desktop handoff.
 * - Short operator session TTL (default 8h) and step-up freshness window (default 10m).
 * - Atomic Redis Lua (`EVALSHA`) rate limiting with bounded batch-evicting in-memory fallback.
 */
export const ADMIN_CLIENT_IP_HEADER = 'x-mindspace-client-ip';

const adminAuthRateLimiter = createBoundedRateLimiter({
  keyPrefix: 'ms:admin-auth-rl',
  maxMemoryEntries: 10_000,
});

const SHARED_COOKIE_APEX_DOMAINS = ['usemind.space'] as const;

function resolveAdminCrossSubdomainCookieDomain(): string | undefined {
  const adminOrigins = parseOriginList(env.ADMIN_ORIGIN);
  if (adminOrigins.length === 0) return undefined;
  try {
    const apiHost = new URL(env.BETTER_AUTH_URL).hostname.toLowerCase();
    for (const apex of SHARED_COOKIE_APEX_DOMAINS) {
      const suffix = `.${apex}`;
      if (!apiHost.endsWith(suffix)) continue;
      const allMatch = adminOrigins.every((origin) => {
        const adminHost = new URL(origin).hostname.toLowerCase();
        return adminHost !== apiHost && adminHost.endsWith(suffix);
      });
      if (allMatch) return suffix;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const adminCrossSubdomainCookieDomain = resolveAdminCrossSubdomainCookieDomain();

const rawAdminAuth = betterAuth({
  appName: 'MindSpace Admin',
  basePath: '/api/admin-auth',
  baseURL: env.BETTER_AUTH_URL,
  secret:
    env.NODE_ENV === 'production'
      ? env.ADMIN_BETTER_AUTH_SECRET!
      : env.ADMIN_BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET || env.SESSION_SECRET,
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  trustedOrigins: parseOriginList(env.ADMIN_ORIGIN),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    autoSignIn: false,
  },
  session: {
    expiresIn: env.ADMIN_SESSION_MAX_AGE_SECONDS,
    updateAge: Math.min(1800, Math.floor(env.ADMIN_SESSION_MAX_AGE_SECONDS / 4)),
    freshAge: env.ADMIN_STEP_UP_WINDOW_SECONDS,
  },
  rateLimit: {
    enabled: env.NODE_ENV !== 'test',
    customStorage: {
      consume: (key: string, rule: { window: number; max: number }) =>
        adminAuthRateLimiter.consume(key, rule.window, rule.max),
    },
    window: 60,
    max: 60,
    customRules: {
      '/sign-in/email': { window: 60 * 15, max: 5 },
      '/sign-in/username': { window: 60 * 15, max: 5 },
      '/two-factor/verify-totp': { window: 60 * 15, max: 5 },
      '/two-factor/verify-backup-code': { window: 60 * 15, max: 5 },
    },
  },
  advanced: {
    cookiePrefix: 'mindspace_admin',
    ipAddress: {
      // Rely solely on the Fastify-evaluated `request.ip` header injected by admin-auth.routes.ts
      // after stripping untrusted client-supplied proxy headers.
      ipAddressHeaders: [ADMIN_CLIENT_IP_HEADER],
    },
    crossSubDomainCookies: {
      enabled: Boolean(adminCrossSubdomainCookieDomain),
      ...(adminCrossSubdomainCookieDomain ? { domain: adminCrossSubdomainCookieDomain } : {}),
    },
    defaultCookieAttributes: {
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production' || env.ADMIN_ORIGIN.startsWith('https://'),
      httpOnly: true,
      path: '/',
    },
  },
  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 30,
    }),
    // Keep admin() plugin strictly for schema/ban checks; strip adminAc so ALL
    // privileged mutations MUST go through our audited `/api/v1/admin/*` API.
    admin({
      roles: {
        user: userAc,
        viewer: userAc,
        support: userAc,
        admin: userAc,
        super_admin: userAc,
      },
      defaultRole: 'user',
      adminRoles: [],
    }),
    twoFactor({
      issuer: 'MindSpace Admin',
      totpOptions: {
        digits: 6,
        period: 30,
      },
      backupCodeOptions: {
        amount: 10,
        length: 10,
      },
    }),
  ],
});

export interface AdminAuth {
  handler: (request: Request) => Promise<Response>;
  api: {
    getSession: (args: { headers: Headers }) => Promise<{ user: { id: string }; session: { id: string } } | null>;
  };
}

export const adminAuth: AdminAuth = rawAdminAuth;
