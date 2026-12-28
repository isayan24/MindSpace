import { getRedisClient } from '../redis/client.js';

export const ATOMIC_INCR_WITH_TTL_LUA = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('TTL', KEYS[1])
if count == 1 or ttl < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;

type RedisWithRateLimit = NonNullable<ReturnType<typeof getRedisClient>> & {
  atomicIncrWithTtl?: (key: string, ttlSeconds: string) => Promise<[number, number]>;
};

const patchedRedisClients = new WeakSet<object>();

export function ensureAtomicIncrCommand(redis: RedisWithRateLimit): RedisWithRateLimit {
  if (!patchedRedisClients.has(redis)) {
    patchedRedisClients.add(redis);
    if (typeof redis.defineCommand === 'function' && typeof redis.atomicIncrWithTtl !== 'function') {
      redis.defineCommand('atomicIncrWithTtl', {
        numberOfKeys: 1,
        lua: ATOMIC_INCR_WITH_TTL_LUA,
      });
    }
  }
  return redis;
}

/**
 * Runs an atomic INCR + self-healing EXPIRE in Redis using cached EVALSHA (`defineCommand`).
 * Falls back to `eval` if a mock/custom client does not implement `defineCommand`.
 */
export async function atomicIncrWithTtl(
  redisKey: string,
  ttlSeconds: number,
): Promise<[number, number] | null> {
  const rawRedis = getRedisClient() as RedisWithRateLimit | null;
  if (!rawRedis) return null;

  const redis = ensureAtomicIncrCommand(rawRedis);
  if (typeof redis.atomicIncrWithTtl === 'function') {
    const res = await redis.atomicIncrWithTtl(redisKey, String(ttlSeconds));
    return [Number(res?.[0] ?? 0), Number(res?.[1] ?? ttlSeconds)];
  }
  const res = (await redis.eval(
    ATOMIC_INCR_WITH_TTL_LUA,
    1,
    redisKey,
    String(ttlSeconds),
  )) as [number, number];
  return [Number(res?.[0] ?? 0), Number(res?.[1] ?? ttlSeconds)];
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfter: number | null;
}

export interface BoundedRateLimiterOptions {
  keyPrefix: string;
  maxMemoryEntries?: number;
  sweepIntervalMs?: number;
  evictionFraction?: number;
}

/**
 * Shared Redis-backed atomic rate limiter with bounded, batch-evicting in-memory fallback.
 * Avoids O(N) full-map scans on every request when at capacity.
 */
export function createBoundedRateLimiter(options: BoundedRateLimiterOptions) {
  const maxEntries = options.maxMemoryEntries ?? 10_000;
  const sweepIntervalMs = options.sweepIntervalMs ?? 1_000;
  const evictionCount = Math.max(1, Math.floor(maxEntries * (options.evictionFraction ?? 0.1)));
  const store = new Map<string, { count: number; resetAt: number }>();
  let lastSweepAt = 0;

  const makeRoomIfNeeded = (now: number) => {
    if (store.size < maxEntries) return;
    if (now - lastSweepAt >= sweepIntervalMs) {
      lastSweepAt = now;
      for (const [entryKey, entry] of store) {
        if (entry.resetAt <= now) store.delete(entryKey);
      }
    }
    if (store.size >= maxEntries) {
      let removed = 0;
      for (const key of store.keys()) {
        store.delete(key);
        removed += 1;
        if (removed >= evictionCount) break;
      }
    }
  };

  const consumeMemory = (key: string, windowSeconds: number, max: number): RateLimitDecision => {
    const now = Date.now();
    const existing = store.get(key);
    if (!existing || existing.resetAt <= now) {
      makeRoomIfNeeded(now);
      store.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
      return { allowed: true, retryAfter: null };
    }
    existing.count += 1;
    if (existing.count > max) {
      return {
        allowed: false,
        retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    return { allowed: true, retryAfter: null };
  };

  return {
    async consume(key: string, windowSeconds: number, max: number): Promise<RateLimitDecision> {
      try {
        const res = await atomicIncrWithTtl(`${options.keyPrefix}:${key}`, windowSeconds);
        if (res) {
          const [count, ttl] = res;
          if (count > max) {
            return { allowed: false, retryAfter: ttl > 0 ? ttl : windowSeconds };
          }
          return { allowed: true, retryAfter: null };
        }
      } catch {
        // Fall through to bounded in-memory fallback when Redis is unavailable
      }
      return consumeMemory(key, windowSeconds, max);
    },

    async clear(key: string): Promise<void> {
      store.delete(key);
      const redis = getRedisClient();
      if (redis) {
        try {
          await redis.del(`${options.keyPrefix}:${key}`);
        } catch {
          // Non-fatal
        }
      }
    },

    _sizeForTests(): number {
      return store.size;
    },
  };
}
