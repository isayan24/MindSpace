import { useQuery } from '@tanstack/react-query';
import { adminApi } from '#/lib/api';
import { adminKeys } from '#/lib/query-keys';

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

export interface OverviewTrendPoint {
  date: string;
  signups: number;
  resources: number;
  storageBytes: string;
}

export function useOverviewSummary() {
  return useQuery({
    queryKey: adminKeys.overview.summary(),
    queryFn: ({ signal }) =>
      adminApi.get('overview/summary', { signal }).json<{ data: OverviewSummary }>(),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
}

export interface LandingVisitsPoint {
  day: string;
  count: number;
}

export interface LandingVisitsStats {
  total: number;
  last7Days: number;
  last30Days: number;
  pendingBuffer: number;
  lastFlushedAt: string | null;
  range: '7d' | '30d' | '90d';
  points: LandingVisitsPoint[];
}

export function useOverviewTrends(range: '7d' | '30d' | '90d') {
  return useQuery({
    queryKey: adminKeys.overview.trends(range),
    queryFn: ({ signal }) =>
      adminApi
        .get('overview/trends', { searchParams: { range }, signal })
        .json<{ data: { range: string; points: OverviewTrendPoint[] } }>(),
  });
}

export function useLandingVisits(range: '7d' | '30d' | '90d') {
  return useQuery({
    queryKey: adminKeys.overview.visits(range),
    queryFn: ({ signal }) =>
      adminApi
        .get('overview/visits', { searchParams: { range }, signal })
        .json<{ data: LandingVisitsStats }>(),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
}
