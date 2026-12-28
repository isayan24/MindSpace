import type { ReactNode } from 'react';
import { Outlet, createRootRouteWithContext, HeadContent, Scripts } from '@tanstack/react-router';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { StepUpAuthDialog } from '#/components/dialogs';
import { ToastViewport } from '#/components/ui';
import appCss from '#/styles.css?url';

export interface AdminRouterContext {
  queryClient: QueryClient;
}

export function RootErrorComponent({ error, reset }: { error: unknown; reset?: () => void }) {
  const message = error instanceof Error ? error.message : 'An unexpected rendering error occurred.';
  const handleRetry = () => {
    if (typeof reset === 'function') {
      reset();
    } else if (typeof window !== 'undefined') {
      window.location.assign('/');
    }
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--ms-bg-canvas)] px-4">
      <div className="w-full max-w-[440px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-danger)]/35 bg-[var(--ms-bg-surface)] p-6 text-center">
        <h1 className="text-[18px] font-semibold text-[var(--ms-text-primary)]">
          Something went wrong
        </h1>
        <p className="mt-2 text-[13px] text-[var(--ms-text-secondary)]">{message}</p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={handleRetry}
            className="h-9 rounded-[var(--ms-radius-md)] bg-[var(--ms-primary)] px-4 text-[13px] font-medium text-[var(--ms-primary-foreground)] hover:bg-[var(--ms-primary-hover)]"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.location.assign('/');
              }
            }}
            className="h-9 rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] px-4 text-[13px] font-medium text-[var(--ms-text-primary)] hover:bg-[var(--ms-bg-hover)]"
          >
            Reload dashboard
          </button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<AdminRouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'MindSpace Admin' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  shellComponent: RootShell,
  errorComponent: RootErrorComponent,
  component: RootComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <StepUpAuthDialog />
      <ToastViewport />
    </QueryClientProvider>
  );
}
