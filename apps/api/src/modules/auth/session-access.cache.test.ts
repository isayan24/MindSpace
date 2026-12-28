import { describe, expect, it } from 'vitest';
import {
  getCachedSessionAccess,
  invalidateSessionAccess,
  invalidateUserAccess,
  setCachedSessionAccess,
  type CacheRedisLike,
} from './session-access.cache.js';

function createMemoryRedis(): CacheRedisLike {
  const store = new Map<string, string>();
  return {
    async mget(...keys: string[]) {
      return keys.map((k) => store.get(k) ?? null);
    },
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async set(key: string, value: string) {
      store.set(key, value);
      return 'OK';
    },
    async del(...keys: string[]) {
      let deleted = 0;
      for (const k of keys) {
        if (store.delete(k)) deleted++;
      }
      return deleted;
    },
    async incr(key: string) {
      const next = (Number.parseInt(store.get(key) ?? '0', 10) || 0) + 1;
      store.set(key, String(next));
      return next;
    },
    async expire() {
      return 1;
    },
  };
}

describe('session-access Redis cache', () => {
  it('round-trips Dates, BigInt quotas, and restrictions accurately', async () => {
    const redis = createMemoryRedis();
    const banExpires = new Date('2027-01-01T00:00:00.000Z');
    await setCachedSessionAccess(
      'sess-1',
      {
        userId: 'user-1',
        revokedAt: null,
        banned: false,
        banExpires,
        restrictions: ['NO_UPLOADS', 'NO_SYNC'],
        storageQuotaBytes: 1024n * 1024n * 1024n * 5n,
        workspaceLimit: 10,
      },
      30,
      redis,
    );

    const hit = await getCachedSessionAccess('sess-1', 'user-1', redis);
    expect(hit).not.toBeNull();
    expect(hit!.userId).toBe('user-1');
    expect(hit!.banExpires?.toISOString()).toBe(banExpires.toISOString());
    expect(hit!.restrictions).toEqual(['NO_UPLOADS', 'NO_SYNC']);
    expect(hit!.storageQuotaBytes).toBe(5368709120n);
    expect(hit!.workspaceLimit).toBe(10);
  });

  it('invalidates all sessions of a user in O(1) via user version bump', async () => {
    const redis = createMemoryRedis();
    const record = {
      userId: 'user-1',
      revokedAt: null,
      banned: false,
      banExpires: null,
      restrictions: [] as [],
      storageQuotaBytes: null,
      workspaceLimit: null,
    };
    await setCachedSessionAccess('sess-a', record, 30, redis);
    await setCachedSessionAccess('sess-b', record, 30, redis);

    expect(await getCachedSessionAccess('sess-a', 'user-1', redis)).not.toBeNull();
    await invalidateUserAccess('user-1', redis);
    expect(await getCachedSessionAccess('sess-a', 'user-1', redis)).toBeNull();
    expect(await getCachedSessionAccess('sess-b', 'user-1', redis)).toBeNull();
  });

  it('invalidates a single session without affecting other sessions', async () => {
    const redis = createMemoryRedis();
    const record = {
      userId: 'user-1',
      revokedAt: null,
      banned: false,
      banExpires: null,
      restrictions: [] as [],
      storageQuotaBytes: null,
      workspaceLimit: null,
    };
    await setCachedSessionAccess('sess-a', record, 30, redis);
    await setCachedSessionAccess('sess-b', record, 30, redis);

    await invalidateSessionAccess('sess-a', redis);
    expect(await getCachedSessionAccess('sess-a', 'user-1', redis)).toBeNull();
    expect(await getCachedSessionAccess('sess-b', 'user-1', redis)).not.toBeNull();
  });

  it('degrades to cache miss (null) on Redis errors so callers fall back to PostgreSQL', async () => {
    const brokenRedis: CacheRedisLike = {
      mget: async () => {
        throw new Error('ECONNREFUSED');
      },
      get: async () => {
        throw new Error('ECONNREFUSED');
      },
      set: async () => {
        throw new Error('ECONNREFUSED');
      },
      del: async () => {
        throw new Error('ECONNREFUSED');
      },
      incr: async () => {
        throw new Error('ECONNREFUSED');
      },
      expire: async () => {
        throw new Error('ECONNREFUSED');
      },
    };

    await expect(setCachedSessionAccess('sess-1', {
      userId: 'user-1',
      revokedAt: null,
      banned: false,
      banExpires: null,
      restrictions: [],
      storageQuotaBytes: null,
      workspaceLimit: null,
    }, 30, brokenRedis)).resolves.toBeUndefined();
    await expect(getCachedSessionAccess('sess-1', 'user-1', brokenRedis)).resolves.toBeNull();
    await expect(invalidateSessionAccess('sess-1', brokenRedis)).resolves.toBeUndefined();
    await expect(invalidateUserAccess('user-1', brokenRedis)).resolves.toBeUndefined();
  });
});
