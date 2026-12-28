import { prisma } from '@mindspace/db';
import { getRedisClient } from '../../core/redis/client.js';
import { env } from '../../config/env.js';

export const REDIS_PENDING_KEY = 'site_visits:pending';
export const REDIS_TOTAL_CACHE_KEY = 'site_visits:total_cache';
export const REDIS_LAST_FLUSH_KEY = 'site_visits:last_flushed_at';

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

// In-memory fallback when Redis is unset or unavailable
const memoryPending = new Map<string, number>();
let memoryTotalCache: { total: number; expiresAt: number } | null = null;
let memoryLastFlushedAt: string | null = null;

// Single-flight guards so concurrent requests/timers never stampede
let inFlightFlush: Promise<number> | null = null;
let inFlightTotalLoad: Promise<number> | null = null;
let flushTimer: NodeJS.Timeout | null = null;

export function toUtcDayKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function buildUtcDayRange(days: number, now: Date = new Date()): string[] {
  const result: string[] = [];
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  for (let i = days - 1; i >= 0; i--) {
    result.push(new Date(base - i * 86_400_000).toISOString().slice(0, 10));
  }
  return result;
}

function addDaysUtc(dayKey: string, offsetDays: number): Date {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + offsetDays));
}

function parseDayEntries(raw: Record<string, string>): Map<string, number> {
  const parsed = new Map<string, number>();
  for (const [day, val] of Object.entries(raw)) {
    if (!DAY_KEY_RE.test(day)) continue;
    const count = Number.parseInt(val, 10);
    if (Number.isFinite(count) && count > 0) {
      parsed.set(day, count);
    }
  }
  return parsed;
}

function mergeIntoMemory(entries: Map<string, number>): void {
  for (const [day, count] of entries) {
    memoryPending.set(day, (memoryPending.get(day) ?? 0) + count);
  }
}

async function mergeBackIntoRedis(entries: Map<string, number>): Promise<void> {
  const redis = getRedisClient();
  if (!redis) {
    mergeIntoMemory(entries);
    return;
  }
  try {
    const pipeline = redis.pipeline();
    for (const [day, count] of entries) {
      pipeline.hincrby(REDIS_PENDING_KEY, day, count);
    }
    await pipeline.exec();
  } catch {
    mergeIntoMemory(entries);
  }
}

/**
 * Buffers a single visit in Redis (HINCRBY) or in-memory fallback.
 * O(1), zero database queries on the request hot path.
 */
export async function recordVisit(now: Date = new Date()): Promise<void> {
  const day = toUtcDayKey(now);
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.hincrby(REDIS_PENDING_KEY, day, 1);
      return;
    } catch {
      // Fall through to in-memory buffer so visits are never lost
    }
  }
  memoryPending.set(day, (memoryPending.get(day) ?? 0) + 1);
}

/**
 * Persists a map of UTC day -> delta count into Postgres using a single atomic upsert query.
 */
export async function upsertVisitBuckets(entries: Map<string, number>): Promise<number> {
  if (entries.size === 0) return 0;

  const days = Array.from(entries.entries()).filter(([, c]) => c > 0);
  if (days.length === 0) return 0;

  const params: unknown[] = [];
  const valueClauses = days.map(([day, count], idx) => {
    const base = idx * 2;
    params.push(day, count);
    return `($${base + 1}::date, $${base + 2}::bigint, NOW())`;
  });

  const sql = `
    INSERT INTO "site_visit_daily" ("day", "count", "updatedAt")
    VALUES ${valueClauses.join(', ')}
    ON CONFLICT ("day") DO UPDATE
    SET "count" = "site_visit_daily"."count" + EXCLUDED."count",
        "updatedAt" = NOW()
  `;

  await prisma.$executeRawUnsafe(sql, ...params);

  let totalFlushed = 0;
  for (const [, count] of days) totalFlushed += count;
  return totalFlushed;
}

async function drainRedisPending(): Promise<Map<string, number>> {
  const redis = getRedisClient();
  if (!redis) return new Map();

  const snapshotKey = `site_visits:flushing:${process.pid}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  try {
    await redis.rename(REDIS_PENDING_KEY, snapshotKey);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('no such key') || msg.includes('ERR no such key')) {
      return new Map();
    }
    throw err;
  }

  try {
    const raw = await redis.hgetall(snapshotKey);
    await redis.del(snapshotKey);
    return parseDayEntries(raw);
  } catch (err) {
    // Best-effort cleanup/restore if hgetall fails after rename
    try {
      const raw = await redis.hgetall(snapshotKey);
      const recovered = parseDayEntries(raw);
      if (recovered.size > 0) {
        await mergeBackIntoRedis(recovered);
      }
      await redis.del(snapshotKey);
    } catch {
      // Leave snapshot key for manual inspection rather than losing data
    }
    throw err;
  }
}

function drainMemoryPending(): Map<string, number> {
  if (memoryPending.size === 0) return new Map();
  const snapshot = new Map(memoryPending);
  memoryPending.clear();
  return snapshot;
}

async function queryTotalFromDb(): Promise<number> {
  const agg = await prisma.siteVisitDaily.aggregate({
    _sum: { count: true },
  });
  return Number(agg._sum.count ?? 0n);
}

async function setCachedTotal(total: number): Promise<void> {
  const ttlSeconds = Math.max(10, env.VISITS_CACHE_TTL_SECONDS);
  memoryTotalCache = { total, expiresAt: Date.now() + ttlSeconds * 1000 };

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(REDIS_TOTAL_CACHE_KEY, String(total), 'EX', ttlSeconds);
    } catch {
      // In-memory cache already updated
    }
  }
}

async function setLastFlushedAt(iso: string): Promise<void> {
  memoryLastFlushedAt = iso;
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(REDIS_LAST_FLUSH_KEY, iso);
    } catch {
      // Non-fatal
    }
  }
}

async function runFlush(): Promise<number> {
  const memorySnapshot = drainMemoryPending();
  let redisSnapshot = new Map<string, number>();

  try {
    redisSnapshot = await drainRedisPending();
  } catch {
    // If Redis failed during drain, still flush memory snapshot
  }

  const combined = new Map<string, number>();
  for (const [day, count] of memorySnapshot) {
    combined.set(day, (combined.get(day) ?? 0) + count);
  }
  for (const [day, count] of redisSnapshot) {
    combined.set(day, (combined.get(day) ?? 0) + count);
  }

  if (combined.size === 0) {
    return 0;
  }

  try {
    const flushed = await upsertVisitBuckets(combined);
    const nowIso = new Date().toISOString();
    await setLastFlushedAt(nowIso);

    // Refresh cached total after a successful flush so delayed display advances cleanly
    try {
      const freshTotal = await queryTotalFromDb();
      await setCachedTotal(freshTotal);
    } catch {
      // Cache will refresh on next read
    }

    return flushed;
  } catch (err) {
    // Roll back counts so zero visits are lost on transient DB errors
    await mergeBackIntoRedis(combined);
    throw err;
  }
}

/**
 * Atomically drains pending Redis + in-memory visit counts into PostgreSQL.
 * Safe to call concurrently or across multiple replicas.
 */
export async function flushPendingVisits(): Promise<number> {
  if (inFlightFlush) return inFlightFlush;
  inFlightFlush = runFlush().finally(() => {
    inFlightFlush = null;
  });
  return inFlightFlush;
}

/**
 * Returns the cached all-time landing page visitor total (intentionally non-real-time).
 */
export async function getCachedTotalVisits(): Promise<number> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const cached = await redis.get(REDIS_TOTAL_CACHE_KEY);
      if (cached !== null) {
        const num = Number.parseInt(cached, 10);
        if (Number.isFinite(num) && num >= 0) {
          memoryTotalCache = {
            total: num,
            expiresAt: Date.now() + Math.max(10, env.VISITS_CACHE_TTL_SECONDS) * 1000,
          };
          return num;
        }
      }
    } catch {
      // Fall through to in-memory cache
    }
  }

  if (memoryTotalCache && memoryTotalCache.expiresAt > Date.now()) {
    return memoryTotalCache.total;
  }

  if (inFlightTotalLoad) return inFlightTotalLoad;

  inFlightTotalLoad = queryTotalFromDb()
    .then(async (total) => {
      await setCachedTotal(total);
      return total;
    })
    .finally(() => {
      inFlightTotalLoad = null;
    });

  return inFlightTotalLoad;
}

export async function getPendingVisitsCount(): Promise<number> {
  let total = 0;
  for (const count of memoryPending.values()) total += count;

  const redis = getRedisClient();
  if (redis) {
    try {
      const raw = await redis.hgetall(REDIS_PENDING_KEY);
      for (const count of parseDayEntries(raw).values()) total += count;
    } catch {
      // Return memory pending count only
    }
  }
  return total;
}

export async function getLastFlushedAt(): Promise<string | null> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const value = await redis.get(REDIS_LAST_FLUSH_KEY);
      if (value) return value;
    } catch {
      // Fall back to in-memory timestamp
    }
  }
  return memoryLastFlushedAt;
}

export interface AdminVisitsStats {
  total: number;
  last7Days: number;
  last30Days: number;
  pendingBuffer: number;
  lastFlushedAt: string | null;
  range: '7d' | '30d' | '90d';
  points: Array<{ day: string; count: number }>;
}

export async function getAdminVisitsStats(range: '7d' | '30d' | '90d'): Promise<AdminVisitsStats> {
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const now = new Date();
  const todayKey = toUtcDayKey(now);
  const start7Key = buildUtcDayRange(7, now)[0]!;
  const start30Key = buildUtcDayRange(30, now)[0]!;
  const rangeKeys = buildUtcDayRange(days, now);
  const rangeStartDate = addDaysUtc(rangeKeys[0]!, 0);
  const start30Date = addDaysUtc(start30Key, 0);
  const queryStartDate = rangeStartDate < start30Date ? rangeStartDate : start30Date;
  const queryEndDate = addDaysUtc(todayKey, 0);

  const [totalAgg, rows, pendingBuffer, lastFlushedAt] = await Promise.all([
    prisma.siteVisitDaily.aggregate({ _sum: { count: true } }),
    prisma.siteVisitDaily.findMany({
      where: {
        day: {
          gte: queryStartDate,
          lte: queryEndDate,
        },
      },
      orderBy: { day: 'asc' },
    }),
    getPendingVisitsCount(),
    getLastFlushedAt(),
  ]);

  const byDay = new Map<string, number>();
  let last7Days = 0;
  let last30Days = 0;

  for (const row of rows) {
    const key = toUtcDayKey(row.day);
    const count = Number(row.count);
    byDay.set(key, count);
    if (key >= start7Key && key <= todayKey) last7Days += count;
    if (key >= start30Key && key <= todayKey) last30Days += count;
  }

  const points = rangeKeys.map((day) => ({
    day,
    count: byDay.get(day) ?? 0,
  }));

  return {
    total: Number(totalAgg._sum.count ?? 0n),
    last7Days,
    last30Days,
    pendingBuffer,
    lastFlushedAt,
    range,
    points,
  };
}

export function startVisitsFlusher(logger?: {
  info: (msg: string) => void;
  error: (err: unknown, msg: string) => void;
}): () => void {
  if (flushTimer) return stopVisitsFlusher;
  const intervalMs = Math.max(10_000, env.VISITS_FLUSH_INTERVAL_MS);

  flushTimer = setInterval(() => {
    flushPendingVisits()
      .then((count) => {
        if (count > 0) {
          logger?.info(`[Visits] Flushed ${count} buffered visit(s) to PostgreSQL`);
        }
      })
      .catch((err) => {
        logger?.error(err, '[Visits] Failed to flush buffered visits (counts preserved)');
      });
  }, intervalMs);

  // Do not keep Node event loop alive solely for this timer
  if (typeof flushTimer.unref === 'function') {
    flushTimer.unref();
  }

  return stopVisitsFlusher;
}

export function stopVisitsFlusher(): void {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
}

export function _resetVisitsStateForTests(): void {
  memoryPending.clear();
  memoryTotalCache = null;
  memoryLastFlushedAt = null;
  inFlightFlush = null;
  inFlightTotalLoad = null;
  stopVisitsFlusher();
}
