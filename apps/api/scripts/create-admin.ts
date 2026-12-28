/**
 * One-time manual CLI script to bootstrap the first MindSpace `super_admin`.
 *
 * DO NOT commit real credentials. Pass values via environment variables:
 *   ADMIN_EMAIL="you@example.com" \
 *   ADMIN_USERNAME="your_handle" \
 *   ADMIN_NAME="Your Name" \
 *   ADMIN_PASSWORD="use-a-strong-unique-password-12+-chars" \
 *   pnpm --filter @mindspace/api exec tsx scripts/create-admin.ts
 *
 * Run ONLY after applying the Prisma schema migration and running `prisma generate`.
 */
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';

// Load repo root .env and local .env BEFORE importing @mindspace/db
loadDotenv({ path: resolve(process.cwd(), '../../.env') });
loadDotenv();

const bootstrapSchema = z.object({
  email: z.string().trim().email().transform((v) => v.toLowerCase()),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username must contain only letters, numbers, and underscores')
    .transform((v) => v.toLowerCase()),
  name: z.string().trim().min(2).max(100),
  password: z.string().min(12, 'Password must be at least 12 characters long').max(128),
});

async function main() {
  const parsed = bootstrapSchema.safeParse({
    email: process.env.ADMIN_EMAIL,
    username: process.env.ADMIN_USERNAME,
    name: process.env.ADMIN_NAME,
    password: process.env.ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    console.error('Invalid bootstrap environment variables:', parsed.error.flatten().fieldErrors);
    process.exit(1);
  }

  const { email, username, name, password } = parsed.data;
  const passwordHash = await hashPassword(password);

  const { prisma } = await import('@mindspace/db');
  const db = prisma as unknown as {
    $transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T>;
  };

  let result: { id: string; email: string; username: string | null };
  try {
    result = await db.$transaction(async (rawTx) => {
    const tx = rawTx as {
      user: {
        findUnique(args: Record<string, unknown>): Promise<{ id: string } | null>;
        create(args: Record<string, unknown>): Promise<{ id: string; email: string; username: string | null }>;
        update(args: Record<string, unknown>): Promise<{ id: string; email: string; username: string | null }>;
      };
      account: {
        findFirst(args: Record<string, unknown>): Promise<{ id: string } | null>;
        create(args: Record<string, unknown>): Promise<unknown>;
        update(args: Record<string, unknown>): Promise<unknown>;
      };
    };

    const existing = await tx.user.findUnique({
      where: { email },
      select: { id: true },
    });

    const user = existing
      ? await tx.user.update({
          where: { id: existing.id },
          data: {
            username,
            displayUsername: username,
            name,
            emailVerified: true,
            role: 'super_admin',
            banned: false,
            banReason: null,
            banExpires: null,
          },
          select: { id: true, email: true, username: true },
        })
      : await tx.user.create({
          data: {
            email,
            username,
            displayUsername: username,
            name,
            emailVerified: true,
            role: 'super_admin',
            banned: false,
          },
          select: { id: true, email: true, username: true },
        });

    const credentialAccount = await tx.account.findFirst({
      where: { userId: user.id, providerId: 'credential' },
      select: { id: true },
    });

    if (credentialAccount) {
      await tx.account.update({
        where: { id: credentialAccount.id },
        data: { password: passwordHash },
      });
    } else {
      await tx.account.create({
        data: {
          userId: user.id,
          accountId: user.id,
          providerId: 'credential',
          password: passwordHash,
        },
      });
    }

    return user;
    });
  } finally {
    await prisma.$disconnect();
  }

  console.log(`Super admin ready: id=${result.id} email=${result.email} username=${result.username}`);
  console.log('Remember: in production (ADMIN_MFA_REQUIRED=true), enroll TOTP immediately on first sign-in.');
}

main().catch((err) => {
  console.error('Failed to bootstrap super admin:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
