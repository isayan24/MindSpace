import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockAggregate, mockFindMany, mockExecuteRawUnsafe, mockGetRedisClient } = vi.hoisted(() => ({
  mockAggregate: vi.fn(),
  mockFindMany: vi.fn(),
  mockExecuteRawUnsafe: vi.fn(),
  mockGetRedisClient: vi.fn(),
}));

vi.mock('@mindspace/db', () => ({
  prisma: {
    siteVisitDaily: {
      aggregate: mockAggregate,
      findMany: mockFindMany,
    },
    $executeRawUnsafe: mockExecuteRawUnsafe,
  },
}));

vi.mock('../../core/redis/client.js', () => ({
  getRedisClient: mockGetRedisClient,
}));

import { isLikelyBotUserAgent } from './visits.bot-filter.js';
import {
  _resetVisitsStateForTests,
  buildUtcDayRange,
  flushPendingVisits,
  getAdminVisitsStats,
  getCachedTotalVisits,
  getPendingVisitsCount,
  recordVisit,
} from './visits.service.js';

describe('visits.bot-filter', () => {
  it('flags obvious crawlers and HTTP clients', () => {
    expect(isLikelyBotUserAgent('Googlebot/2.1 (+http://www.google.com/bot.html)')).toBe(true);
    expect(isLikelyBotUserAgent('curl/8.5.0')).toBe(true);
    expect(isLikelyBotUserAgent('Mozilla/5.0 HeadlessChrome/120.0')).toBe(true);
    expect(isLikelyBotUserAgent('Playwright/1.50')).toBe(true);
  });

  it('allows normal browser user agents', () => {
    expect(
      isLikelyBotUserAgent(
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      ),
    ).toBe(false);
    expect(
      isLikelyBotUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'),
    ).toBe(false);
    expect(isLikelyBotUserAgent(undefined)).toBe(false);
  });
});

describe('visits.service (in-memory fallback)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetRedisClient.mockReturnValue(null);
    _resetVisitsStateForTests();
  });

  it('buffers repeated visits including same-day refreshes and flushes in one batch', async () => {
    const day = new Date('2026-12-28T10:00:00.000Z');
    await recordVisit(day);
    await recordVisit(day);
    await recordVisit(day);

    expect(await getPendingVisitsCount()).toBe(3);
    expect(mockExecuteRawUnsafe).not.toHaveBeenCalled();

    mockExecuteRawUnsafe.mockResolvedValueOnce(1);
    mockAggregate.mockResolvedValueOnce({ _sum: { count: 103n } });

    const flushed = await flushPendingVisits();
    expect(flushed).toBe(3);
    expect(await getPendingVisitsCount()).toBe(0);
    expect(mockExecuteRawUnsafe).toHaveBeenCalledTimes(1);
    expect(mockExecuteRawUnsafe.mock.calls[0]?.[1]).toBe('2026-12-28');
    expect(mockExecuteRawUnsafe.mock.calls[0]?.[2]).toBe(3);
    expect(await getCachedTotalVisits()).toBe(103);
  });

  it('preserves buffered counts if the database upsert fails', async () => {
    await recordVisit(new Date('2026-12-28T10:00:00.000Z'));
    await recordVisit(new Date('2026-12-28T11:00:00.000Z'));

    mockExecuteRawUnsafe.mockRejectedValueOnce(new Error('DB temporarily unavailable'));

    await expect(flushPendingVisits()).rejects.toThrow('DB temporarily unavailable');
    expect(await getPendingVisitsCount()).toBe(2);
  });

  it('caches total reads and avoids repeated DB hits', async () => {
    mockAggregate.mockResolvedValue({ _sum: { count: 42n } });

    const [a, b, c] = await Promise.all([
      getCachedTotalVisits(),
      getCachedTotalVisits(),
      getCachedTotalVisits(),
    ]);

    expect([a, b, c]).toEqual([42, 42, 42]);
    expect(mockAggregate).toHaveBeenCalledTimes(1);

    const d = await getCachedTotalVisits();
    expect(d).toBe(42);
    expect(mockAggregate).toHaveBeenCalledTimes(1);
  });

  it('computes rolling 7d, 30d, total, and gap-filled points', async () => {
    const today = buildUtcDayRange(1)[0]!;
    const last7 = buildUtcDayRange(7);
    const oldest7 = last7[0]!;
    const last30 = buildUtcDayRange(30);
    const oldest30 = last30[0]!;

    mockAggregate.mockResolvedValueOnce({ _sum: { count: 500n } });
    mockFindMany.mockResolvedValueOnce([
      { day: new Date(`${oldest30}T00:00:00.000Z`), count: 20n },
      { day: new Date(`${oldest7}T00:00:00.000Z`), count: 5n },
      { day: new Date(`${today}T00:00:00.000Z`), count: 10n },
    ]);

    const stats = await getAdminVisitsStats('7d');
    expect(stats.total).toBe(500);
    expect(stats.last7Days).toBe(15);
    expect(stats.last30Days).toBe(35);
    expect(stats.points).toHaveLength(7);
    expect(stats.points[0]).toEqual({ day: oldest7, count: 5 });
    expect(stats.points[6]).toEqual({ day: today, count: 10 });
    expect(stats.points[3]?.count).toBe(0);
  });
});

describe('visits.service (Redis path)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    _resetVisitsStateForTests();
  });

  it('uses HINCRBY on write and atomic rename + rollback on flush failure', async () => {
    const hincrby = vi.fn().mockResolvedValue(1);
    const rename = vi.fn().mockResolvedValue('OK');
    const hgetall = vi.fn().mockResolvedValue({ '2026-12-28': '4' });
    const del = vi.fn().mockResolvedValue(1);
    const pipelineExec = vi.fn().mockResolvedValue([]);
    const pipelineHincrby = vi.fn();
    const pipeline = vi.fn().mockReturnValue({
      hincrby: pipelineHincrby,
      exec: pipelineExec,
    });

    mockGetRedisClient.mockReturnValue({
      hincrby,
      rename,
      hgetall,
      del,
      pipeline,
      set: vi.fn().mockResolvedValue('OK'),
      get: vi.fn().mockResolvedValue(null),
    });

    await recordVisit(new Date('2026-12-28T12:00:00.000Z'));
    expect(hincrby).toHaveBeenCalledWith('site_visits:pending', '2026-12-28', 1);

    mockExecuteRawUnsafe.mockRejectedValueOnce(new Error('DB down'));
    await expect(flushPendingVisits()).rejects.toThrow('DB down');

    expect(rename).toHaveBeenCalledTimes(1);
    expect(hgetall).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledTimes(1);
    expect(pipelineHincrby).toHaveBeenCalledWith('site_visits:pending', '2026-12-28', 4);
    expect(pipelineExec).toHaveBeenCalledTimes(1);
  });
});
