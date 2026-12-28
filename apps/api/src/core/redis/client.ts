import { Redis } from 'ioredis';
import { env } from '../../config/env.js';

let client: Redis | null = null;
let lastErrorLoggedAt = 0;
const ERROR_LOG_INTERVAL_MS = 60_000;

export function isRedisConfigured(): boolean {
  return Boolean(env.REDIS_URL && env.REDIS_URL.trim().length > 0);
}

/**
 * Returns the shared optional Redis client, or `null` when `REDIS_URL` is unset.
 * Never throws on connection failure — callers degrade gracefully to PostgreSQL.
 */
export function getRedisClient(): Redis | null {
  if (!isRedisConfigured()) return null;
  if (client) return client;

  client = new Redis(env.REDIS_URL!, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 2000,
    lazyConnect: false,
    retryStrategy: (times) => Math.min(times * 200, 5000),
  });

  client.on('error', (err) => {
    const now = Date.now();
    if (now - lastErrorLoggedAt > ERROR_LOG_INTERVAL_MS) {
      lastErrorLoggedAt = now;
      console.warn('[Redis] Connection error (falling back to PostgreSQL):', err.message);
    }
  });

  return client;
}

export async function closeRedisClient(): Promise<void> {
  if (!client) return;
  const active = client;
  client = null;
  await active.quit().catch(() => {
    active.disconnect();
  });
}
