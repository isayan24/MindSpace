import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { createAdminQueryClient, registerBrowserQueryClient } from './lib/query-client';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const queryClient = createAdminQueryClient();
  registerBrowserQueryClient(queryClient);

  return createTanStackRouter({
    routeTree,
    context: {
      queryClient,
    },
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
