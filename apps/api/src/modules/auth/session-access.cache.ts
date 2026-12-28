import type { UserRestriction } from '@mindspace/shared';
import { getRedisClient } from '../../core/redis/client.js';
import { atomicIncrWithTtl } from '../../core/rate-limit/rate-limiter.js';

export const SESSION_ACCESS_TTL_SECONDS = 30;
const USER_VERSION_TTL_SECONDS = 86_400; // 24h — well above session cache TTL

export interface CachedSessionAccessRecord {
  userId: string;
  revokedAt: Date | null;
  banned: boolean;
  banExpires: Date | null;
  restrictions: UserRestriction[];
  storageQuotaBytes: bigint | null;
  workspaceLimit: number | null;
}

interface SerializedSessionAccessRecord {
  v: number;
  userId: string;
  revokedAt: string | null;
  banned: boolean;
  banExpires: string | null;
  restrictions: UserRestriction[];
  storageQuotaBytes: string | null;
  workspaceLimit: number | null;
}

export interface CacheRedisLike {
  mget(...keys: string[]): Promise<(string | null)[]>;
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode: 'EX', ttlSeconds: number): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

const sessionKey = (sessionId: string) => `ms:sess-access:${sessionId}`;
const userVersionKey = (userId: string) => `ms:user-access-ver:${userId}`;

export function serializeSessionAccess(
  record: CachedSessionAccessRecord,
  version: number,
): string {
  const payload: SerializedSessionAccessRecord = {
    v: version,
    userId: record.userId,
    revokedAt: record.revokedAt ? record.revokedAt.toISOString() : null,
    banned: record.banned,
    banExpires: record.banExpires ? record.banExpires.toISOString() : null,
    restrictions: record.restrictions,
    storageQuotaBytes: record.storageQuotaBytes !== null ? record.storageQuotaBytes.toString() : null,
    workspaceLimit: record.workspaceLimit,
  };
  return JSON.stringify(payload);
}

export function deserializeSessionAccess(
  raw: string | null,
  currentUserVersion: number,
): CachedSessionAccessRecord | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SerializedSessionAccessRecord;
    if (!parsed || typeof parsed !== 'object' || parsed.v !== currentUserVersion) {
      return null;
    }
    return {
      userId: parsed.userId,
      revokedAt: parsed.revokedAt ? new Date(parsed.revokedAt) : null,
      banned: Boolean(parsed.banned),
      banExpires: parsed.banExpires ? new Date(parsed.banExpires) : null,
      restrictions: Array.isArray(parsed.restrictions) ? parsed.restrictions : [],
      storageQuotaBytes:
        parsed.storageQuotaBytes !== null && parsed.storageQuotaBytes !== undefined
          ? BigInt(parsed.storageQuotaBytes)
          : null,
      workspaceLimit:
        typeof parsed.workspaceLimit === 'number' ? parsed.workspaceLimit : null,
    };
  } catch {
    return null;
  }
}

/**
 * Reads cached session + user access state in one round-trip (`MGET`).
 * Always returns `null` on cache miss or Redis failure so callers fall back to PostgreSQL.
 */
export async function getCachedSessionAccess(
  sessionId: string,
  userId: string,
  redisOverride?: CacheRedisLike | null,
): Promise<CachedSessionAccessRecord | null> {
  const redis = redisOverride !== undefined ? redisOverride : (getRedisClient() as unknown as CacheRedisLike | null);
  if (!redis) return null;

  try {
    const [rawRecord, rawVersion] = await redis.mget(sessionKey(sessionId), userVersionKey(userId));
    if (!rawRecord) return null;
    const version = rawVersion ? Number.parseInt(rawVersion, 10) || 0 : 0;
    return deserializeSessionAccess(rawRecord, version);
  } catch {
    return null;
  }
}

/**
 * Reads the current user-access version from Redis BEFORE querying PostgreSQL
 * so concurrent invalidations cannot be overwritten by a stale DB snapshot.
 */
export async function getUserAccessVersion(
  userId: string,
  redisOverride?: CacheRedisLike | null,
): Promise<number | null> {
  const redis = redisOverride !== undefined ? redisOverride : (getRedisClient() as unknown as CacheRedisLike | null);
  if (!redis) return null;
  try {
    const rawVersion = await redis.get(userVersionKey(userId));
    return rawVersion ? Number.parseInt(rawVersion, 10) || 0 : 0;
  } catch {
    return null;
  }
}

export async function setCachedSessionAccess(
  sessionId: string,
  record: CachedSessionAccessRecord,
  ttlSeconds = SESSION_ACCESS_TTL_SECONDS,
  redisOverride?: CacheRedisLike | null,
  expectedVersion?: number | null,
): Promise<void> {
  // If the caller checked version before querying Postgres and Redis failed (null),
  // skip writing so a recovered Redis cannot cache a stale snapshot under a bumped version.
  if (expectedVersion === null) return;
  const redis = redisOverride !== undefined ? redisOverride : (getRedisClient() as unknown as CacheRedisLike | null);
  if (!redis) return;

  try {
    const rawCurrent = await redis.get(userVersionKey(record.userId));
    const currentVersion = rawCurrent ? Number.parseInt(rawCurrent, 10) || 0 : 0;
    // If the user's access version bumped while we queried PostgreSQL, skip caching the stale snapshot
    if (expectedVersion !== undefined && currentVersion !== expectedVersion) {
      return;
    }
    await redis.set(
      sessionKey(sessionId),
      serializeSessionAccess(record, currentVersion),
      'EX',
      ttlSeconds,
    );
  } catch {
    // Non-fatal: cache misses degrade to PostgreSQL.
  }
}

/**
 * Invalidates a single revoked session immediately in Redis.
 */
export async function invalidateSessionAccess(
  sessionId: string,
  redisOverride?: CacheRedisLike | null,
): Promise<void> {
  const redis = redisOverride !== undefined ? redisOverride : (getRedisClient() as unknown as CacheRedisLike | null);
  if (!redis) return;

  try {
    await redis.del(sessionKey(sessionId));
  } catch {
    // Non-fatal: TTL bounds staleness to SESSION_ACCESS_TTL_SECONDS.
  }
}

/**
 * O(1) invalidation for all sessions of a user (ban, unban, restrict, quota, role, revoke-all).
 * Bumps `ms:user-access-ver:<userId>` instead of scanning keys.
 */
export async function invalidateUserAccess(
  userId: string,
  redisOverride?: CacheRedisLike | null,
): Promise<void> {
  const key = userVersionKey(userId);
  if (redisOverride !== undefined) {
    if (!redisOverride) return;
    try {
      await redisOverride.incr(key);
      await redisOverride.expire(key, USER_VERSION_TTL_SECONDS);
    } catch {
      // Non-fatal: TTL bounds staleness to SESSION_ACCESS_TTL_SECONDS.
    }
    return;
  }

  try {
    await atomicIncrWithTtl(key, USER_VERSION_TTL_SECONDS);
  } catch {
    // Non-fatal: TTL bounds staleness to SESSION_ACCESS_TTL_SECONDS.
  }
}
