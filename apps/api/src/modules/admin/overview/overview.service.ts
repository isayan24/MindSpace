import { prisma } from '@mindspace/db';
import { getRedisClient } from '../../../core/redis/client.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const OVERVIEW_CACHE_KEY = 'ms:admin-overview-summary:v1';
const OVERVIEW_CACHE_TTL_SECONDS = 30;

export interface OverviewSummary {
  users: {
    total: number;
    active24h: number;
    active7d: number;
    active30d: number;
    banned: number;
    restricted: number;
    operators: number;
  };
  content: {
    workspaces: number;
    nodes: number;
    resourcesTotal: number;
    resourcesByType: Record<string, number>;
    annotations: number;
    scratchpads: number;
  };
  storage: {
    objectsCount: number;
    totalBytes: string;
  };
  sessions: {
    activeCount: number;
  };
  generatedAt: string;
}

export async function getOverviewSummary(now = new Date()): Promise<OverviewSummary> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const cached = await redis.get(OVERVIEW_CACHE_KEY);
      if (cached) {
        return JSON.parse(cached) as OverviewSummary;
      }
    } catch {
      // Fall through to live query on Redis error
    }
  }

  const since24h = new Date(now.getTime() - DAY_MS);
  const since7d = new Date(now.getTime() - 7 * DAY_MS);
  const since30d = new Date(now.getTime() - 30 * DAY_MS);

  const [
    totalUsers,
    bannedUsers,
    restrictedUsers,
    operators,
    activeUserRows,
    workspaces,
    nodes,
    resourcesGrouped,
    annotations,
    scratchpads,
    objectsAgg,
    activeSessions,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({
      where: {
        banned: true,
        OR: [{ banExpires: null }, { banExpires: { gt: now } }],
      },
    }),
    prisma.user.count({ where: { NOT: { restrictions: { isEmpty: true } } } }),
    prisma.user.count({ where: { role: { not: 'user' } } }),
    prisma.$queryRaw<Array<{ active24h: bigint; active7d: bigint; active30d: bigint }>>`
      SELECT
        COUNT(DISTINCT "userId") FILTER (WHERE "updatedAt" >= ${since24h})::bigint AS "active24h",
        COUNT(DISTINCT "userId") FILTER (WHERE "updatedAt" >= ${since7d})::bigint AS "active7d",
        COUNT(DISTINCT "userId")::bigint AS "active30d"
      FROM "sessions"
      WHERE "revokedAt" IS NULL AND "updatedAt" >= ${since30d}
    `,
    prisma.workspace.count(),
    prisma.node.count(),
    prisma.resource.groupBy({ by: ['type'], _count: { _all: true } }),
    prisma.annotation.count({ where: { deletedAt: null } }),
    prisma.scratchpad.count(),
    prisma.object.aggregate({ _count: { _all: true }, _sum: { sizeBytes: true } }),
    prisma.session.count({ where: { revokedAt: null, expiresAt: { gt: now } } }),
  ]);

  const activeCounts = activeUserRows[0] ?? { active24h: 0n, active7d: 0n, active30d: 0n };

  const resourcesByType: Record<string, number> = {};
  let resourcesTotal = 0;
  for (const row of resourcesGrouped) {
    resourcesByType[row.type] = row._count._all;
    resourcesTotal += row._count._all;
  }

  const summary: OverviewSummary = {
    users: {
      total: totalUsers,
      active24h: Number(activeCounts.active24h),
      active7d: Number(activeCounts.active7d),
      active30d: Number(activeCounts.active30d),
      banned: bannedUsers,
      restricted: restrictedUsers,
      operators,
    },
    content: {
      workspaces,
      nodes,
      resourcesTotal,
      resourcesByType,
      annotations,
      scratchpads,
    },
    storage: {
      objectsCount: objectsAgg._count._all,
      totalBytes: (objectsAgg._sum.sizeBytes ?? 0n).toString(),
    },
    sessions: {
      activeCount: activeSessions,
    },
    generatedAt: now.toISOString(),
  };

  if (redis) {
    redis.set(OVERVIEW_CACHE_KEY, JSON.stringify(summary), 'EX', OVERVIEW_CACHE_TTL_SECONDS).catch(() => {});
  }

  return summary;
}

export interface OverviewTrendPoint {
  date: string;
  signups: number;
  resources: number;
  storageBytes: string;
}

export async function getOverviewTrends(days: 7 | 30 | 90, now = new Date()): Promise<OverviewTrendPoint[]> {
  const startDate = new Date(now.getTime() - (days - 1) * DAY_MS);
  startDate.setUTCHours(0, 0, 0, 0);

  const [signupRows, resourceRows, storageRows] = await Promise.all([
    prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
      SELECT DATE_TRUNC('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "users"
      WHERE "createdAt" >= ${startDate}
      GROUP BY day
      ORDER BY day ASC
    `,
    prisma.$queryRaw<Array<{ day: Date; count: bigint }>>`
      SELECT DATE_TRUNC('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "resources"
      WHERE "createdAt" >= ${startDate}
      GROUP BY day
      ORDER BY day ASC
    `,
    prisma.$queryRaw<Array<{ day: Date; bytes: bigint }>>`
      SELECT DATE_TRUNC('day', "createdAt") AS day, COALESCE(SUM("sizeBytes"), 0)::bigint AS bytes
      FROM "objects"
      WHERE "createdAt" >= ${startDate}
      GROUP BY day
      ORDER BY day ASC
    `,
  ]);

  const toKey = (d: Date) => d.toISOString().slice(0, 10);
  const signupMap = new Map(signupRows.map((r) => [toKey(new Date(r.day)), Number(r.count)]));
  const resourceMap = new Map(resourceRows.map((r) => [toKey(new Date(r.day)), Number(r.count)]));
  const storageMap = new Map(storageRows.map((r) => [toKey(new Date(r.day)), r.bytes.toString()]));

  const points: OverviewTrendPoint[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(startDate.getTime() + i * DAY_MS);
    const key = toKey(d);
    points.push({
      date: key,
      signups: signupMap.get(key) ?? 0,
      resources: resourceMap.get(key) ?? 0,
      storageBytes: storageMap.get(key) ?? '0',
    });
  }

  return points;
}
