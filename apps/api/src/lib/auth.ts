import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { prisma } from '@mindspace/db';
import { env } from '../config/env.js';

const SHARED_COOKIE_APEX_DOMAINS = ['usemind.space'] as const;

function resolveCrossSubdomainCookieDomain(rawUrl: string): string | undefined {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    for (const apex of SHARED_COOKIE_APEX_DOMAINS) {
      if (host === apex || host.endsWith(`.${apex}`)) {
        return `.${apex}`;
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const crossSubdomainCookieDomain = resolveCrossSubdomainCookieDomain(env.BETTER_AUTH_URL);

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  secret: env.BETTER_AUTH_SECRET || env.SESSION_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins: Array.from(
    new Set([
      ...env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean),
      ...(env.NODE_ENV !== 'production' ? ['http://localhost:3000', 'http://127.0.0.1:3000'] : []),
    ])
  ),
  advanced: {
    cookiePrefix: 'mindspace',
    crossSubDomainCookies: {
      enabled: Boolean(crossSubdomainCookieDomain),
      ...(crossSubdomainCookieDomain ? { domain: crossSubdomainCookieDomain } : {}),
    },
    defaultCookieAttributes: {
      sameSite: 'lax',
      secure: env.BETTER_AUTH_URL.startsWith('https://'),
      httpOnly: true,
    },
  },
  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID || '',
      clientSecret: env.GOOGLE_CLIENT_SECRET || '',
      enabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    },
  },
});

export type Auth = typeof auth;
