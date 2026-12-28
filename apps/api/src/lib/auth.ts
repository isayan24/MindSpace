import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { prisma } from '@mindspace/db';
import { env } from '../config/env.js';

function isSyanSpaceHost(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === 'syan.space' || host.endsWith('.syan.space');
  } catch {
    return false;
  }
}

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
      enabled: isSyanSpaceHost(env.BETTER_AUTH_URL),
      domain: '.syan.space',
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
