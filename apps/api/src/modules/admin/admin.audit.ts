import type { FastifyRequest } from 'fastify';
import type { AdminRole } from '@mindspace/shared';
import { prisma, type Prisma } from '@mindspace/db';

const REDACTED_KEYS = new Set([
  'password',
  'token',
  'accesstoken',
  'refreshtoken',
  'idtoken',
  'secret',
  'totpsecret',
  'backupcodes',
  'cookie',
  'authorization',
]);

/**
 * Recursively strips secret fields before writing audit state snapshots.
 */
export function sanitizeAuditState(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuditState(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        clean[key] = '[Redacted]';
      } else {
        clean[key] = sanitizeAuditState(val, depth + 1);
      }
    }
    return clean;
  }
  return value;
}

export interface AuditLogInput {
  actorId: string;
  actorRole: AdminRole;
  action: string;
  targetType: 'user' | 'session' | 'system' | 'storage' | 'sync' | 'setting';
  targetId?: string | null;
  targetUserId?: string | null;
  reason: string;
  beforeState?: unknown;
  afterState?: unknown;
  request?: Pick<FastifyRequest, 'ip' | 'headers' | 'id'>;
}

export interface AuditDbLike {
  adminAuditLog: {
    create(args: { data: Prisma.AdminAuditLogUncheckedCreateInput; select: { id: true } }): Promise<{ id: string }>;
  };
}

/**
 * Append-only AdminAuditLog writer.
 * Pass a Prisma transaction client (`tx`) so mutations and audit entries commit atomically.
 * Never exposes UPDATE or DELETE operations.
 */
export async function writeAuditLog(
  input: AuditLogInput,
  dbClient: AuditDbLike | Prisma.TransactionClient = prisma,
): Promise<{ id: string }> {
  // Trust Fastify's `request.ip` (governed by `trustProxy`) rather than raw leftmost X-Forwarded-For
  const ipAddress = input.request?.ip ?? null;

  const userAgent =
    typeof input.request?.headers?.['user-agent'] === 'string'
      ? input.request.headers['user-agent']
      : null;

  return (dbClient as AuditDbLike).adminAuditLog.create({
    data: {
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      targetUserId: input.targetUserId ?? null,
      reason: input.reason,
      beforeState:
        input.beforeState !== undefined
          ? (sanitizeAuditState(input.beforeState) as Prisma.InputJsonValue)
          : undefined,
      afterState:
        input.afterState !== undefined
          ? (sanitizeAuditState(input.afterState) as Prisma.InputJsonValue)
          : undefined,
      ipAddress,
      userAgent,
      requestId: input.request?.id ? String(input.request.id) : null,
    },
    select: { id: true },
  });
}
