import { describe, it, expect } from 'vitest';
import { createBoundedRateLimiter } from './rate-limiter.js';

describe('createBoundedRateLimiter (in-memory fallback)', () => {
  it('enforces max attempts within window and resets on clear', async () => {
    const limiter = createBoundedRateLimiter({
      keyPrefix: 'test-rl-basic',
      maxMemoryEntries: 100,
    });

    for (let i = 0; i < 3; i++) {
      const decision = await limiter.consume('actor-1', 60, 3);
      expect(decision.allowed).toBe(true);
    }

    const blocked = await limiter.consume('actor-1', 60, 3);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfter).toBeGreaterThan(0);

    await limiter.clear('actor-1');
    const afterClear = await limiter.consume('actor-1', 60, 3);
    expect(afterClear.allowed).toBe(true);
  });

  it('evicts in batches at capacity instead of keeping unbounded entries', async () => {
    const limiter = createBoundedRateLimiter({
      keyPrefix: 'test-rl-cap',
      maxMemoryEntries: 20,
      evictionFraction: 0.25, // evicts 5 at a time
      sweepIntervalMs: 60_000,
    });

    for (let i = 0; i < 20; i++) {
      await limiter.consume(`k-${i}`, 60, 5);
    }
    expect(limiter._sizeForTests()).toBe(20);

    await limiter.consume('k-overflow', 60, 5);
    expect(limiter._sizeForTests()).toBe(16); // 20 - 5 evicted + 1 new
  });
});
