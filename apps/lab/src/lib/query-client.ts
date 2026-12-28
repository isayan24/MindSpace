import { QueryClient } from '@tanstack/react-query';

/**
 * Creates a fresh QueryClient with conservative defaults for the admin console.
 * Instantiating per router/request prevents cross-request PII leakage during SSR.
 */
export function createAdminQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 10_000,
        gcTime: 60_000,
        refetchOnWindowFocus: false,
        retry: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

let browserQueryClient: QueryClient | null = null;

/**
 * Returns the browser-side QueryClient instance (used only by client-side hooks
 * such as `api.ts` 401 handling). On the server, always create a fresh client via
 * `createAdminQueryClient()`.
 */
export function getActiveAdminQueryClient(): QueryClient | null {
  if (typeof window === 'undefined') {
    return null;
  }
  return browserQueryClient;
}

export function registerBrowserQueryClient(client: QueryClient): void {
  if (typeof window !== 'undefined') {
    browserQueryClient = client;
  }
}

export function clearActiveAdminQueryClient(): void {
  const client = getActiveAdminQueryClient();
  if (!client) return;
  void client.cancelQueries();
  client.clear();
}
